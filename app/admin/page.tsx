import { redirect } from "next/navigation";
import AdminUsers from "@/components/AdminUsers";
import AdminApprovals from "@/components/AdminApprovals";
import AdminDashboardFrame from "@/components/AdminDashboardFrame";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";
import AdminProfileChangeRequests from "@/components/AdminProfileChangeRequests";
import AdminAuditLog from "@/components/AdminAuditLog";
import AdminAnalytics from "@/components/AdminAnalytics";

export default async function PlatformAdminPage() {
  const session = await createSupabaseServerClient();
  const { user, profile } = await getCurrentProfile(session);

  if (!user) redirect("/login");

  // Only verified email addresses may access the administrator dashboard.
  if (!user.email_confirmed_at) {
    redirect("/login?error=email_not_verified");
  }

  const allowed = (process.env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

  if (!user.email || !allowed.includes(user.email.toLowerCase())) {
    redirect("/");
  }

  // An administrator allowlist does not override account suspension.
  if (
    !profile ||
    profile.is_suspended ||
    profile.account_status === "suspended"
  ) {
    redirect("/account-suspended");
  }

  const admin = createSupabaseAdminClient();

  // Load platform-wide data.
  const [
    profilesResult,
    institutionsResult,
    membershipsResult,
    jobsResult,
    analysesResult,
  ] = await Promise.all([
    admin
      .from("profiles")
      .select(
        "id,full_name,headline,role,account_status,is_suspended,is_profile_public,created_at",
      )
      .order("created_at", { ascending: false }),

    admin
      .from("institutions")
      .select("id,name,owner_id,invite_code,created_at"),

    admin
      .from("institution_members")
      .select(
        "id,institution_id,student_id,batch_year,is_shortlisted,joined_at",
      ),

    admin
      .from("jobs")
      .select("id,title,recruiter_id,required_skills,is_active,created_at"),

    admin
      .from("repository_analyses")
      .select("id", { count: "exact", head: true }),
  ]);

  const results = [
    profilesResult,
    institutionsResult,
    membershipsResult,
    jobsResult,
    analysesResult,
  ];

  if (results.some((result) => result.error)) {
    console.error(
      "Admin platform directory loading failed:",
      results.map((result) => result.error?.message).filter(Boolean),
    );

    throw new Error("Unable to load administrator dashboard data.");
  }

  const profiles = profilesResult.data || [];
  const institutions = institutionsResult.data || [];
  const memberships = membershipsResult.data || [];
  const jobs = jobsResult.data || [];

  // Load contact emails for administrator-only visibility.
  const profileIds = profiles.map((profile) => profile.id);

  const { data: contacts, error: contactsError } = profileIds.length
    ? await admin
        .from("profile_contacts")
        .select("user_id,email")
        .in("user_id", profileIds)
    : { data: [], error: null };

  if (contactsError) {
    throw new Error("Unable to load platform account contact details.");
  }

  const emailById = new Map(
    (contacts || []).map((contact) => [contact.user_id, contact.email]),
  );

  const institutionById = new Map(
    institutions.map((institution) => [institution.id, institution]),
  );

  const institutionByOwner = new Map(
    institutions.map((institution) => [institution.owner_id, institution]),
  );

  const membershipsByStudent = new Map<string, any[]>();

  for (const membership of memberships) {
    const current = membershipsByStudent.get(membership.student_id) || [];

    current.push(membership);
    membershipsByStudent.set(membership.student_id, current);
  }

  const jobsByRecruiter = new Map<string, any[]>();

  for (const job of jobs) {
    const current = jobsByRecruiter.get(job.recruiter_id) || [];
    current.push(job);
    jobsByRecruiter.set(job.recruiter_id, current);
  }

  // Account approval queue.
  const pending = profiles.filter(
    (profile) =>
      (profile.role === "college" || profile.role === "recruiter") &&
      profile.account_status === "pending",
  );

  // Platform-wide account groups.
  const students = profiles.filter((profile) => profile.role === "student");

  const recruiters = profiles.filter((profile) => profile.role === "recruiter");

  const colleges = profiles.filter((profile) => profile.role === "college");

  const approvedCount = profiles.filter(
    (profile) => profile.account_status === "approved",
  ).length;

  const activeJobs = jobs.filter((job) => job.is_active);

  const suspendedCount = profiles.filter(
    (profile) => profile.is_suspended,
  ).length;

  // College / TPO directory.
  const collegeDirectory = colleges.map((college) => {
    const institution: any = institutionByOwner.get(college.id);

    const members = institution
      ? memberships.filter(
          (membership) => membership.institution_id === institution.id,
        )
      : [];

    return {
      id: college.id,
      name: college.full_name || "College / TPO",
      email: emailById.get(college.id) || "",
      headline: college.headline || "",
      accountStatus: college.account_status,
      isSuspended: college.is_suspended,
      institutionName: institution?.name || "Workspace not created",
      studentCount: members.length,
      shortlistedCount: members.filter((member) => member.is_shortlisted)
        .length,
    };
  });

  // Recruiter directory and their job activity.
  const recruiterDirectory = recruiters.map((recruiter) => {
    const recruiterJobs = jobsByRecruiter.get(recruiter.id) || [];

    return {
      id: recruiter.id,
      name: recruiter.full_name || "Recruiter",
      email: emailById.get(recruiter.id) || "",
      headline: recruiter.headline || "",
      accountStatus: recruiter.account_status,
      isSuspended: recruiter.is_suspended,
      totalJobs: recruiterJobs.length,
      activeJobs: recruiterJobs.filter((job) => job.is_active).length,
      jobTitles: recruiterJobs.map((job) => job.title),
    };
  });

  // Complete student directory, including independent and
  // institution-affiliated students.
  const studentDirectory = students.map((student) => {
    const studentMemberships = membershipsByStudent.get(student.id) || [];

    const affiliations = studentMemberships.map((membership) => {
      const institution: any = institutionById.get(membership.institution_id);

      return {
        name: institution?.name || "Unknown institution",
        batchYear: membership.batch_year,
        isShortlisted: membership.is_shortlisted,
        joinedAt: membership.joined_at,
      };
    });

    return {
      id: student.id,
      name: student.full_name || "Student",
      email: emailById.get(student.id) || "",
      headline: student.headline || "",
      accountStatus: student.account_status,
      isSuspended: student.is_suspended,
      isProfilePublic: student.is_profile_public,
      affiliations,
    };
  });

  const independentStudents = studentDirectory.filter(
    (student) => student.affiliations.length === 0,
  );

  const institutionStudents = studentDirectory.filter(
    (student) => student.affiliations.length > 0,
  );

  const shortlistedMembers = memberships.filter(
    (membership) => membership.is_shortlisted,
  ).length;

  const stats = [
    { label: "Total students", value: students.length, icon: "♧" },
    { label: "Total recruiters", value: recruiters.length, icon: "▤" },
    { label: "Total colleges / TPOs", value: colleges.length, icon: "▦" },
    { label: "Approved accounts", value: approvedCount, icon: "✓" },
    { label: "Pending accounts", value: pending.length, icon: "◷" },
    { label: "Active job postings", value: activeJobs.length, icon: "▣" },
    {
      label: "Repository analyses",
      value: analysesResult.count ?? 0,
      icon: "⌘",
    },
    { label: "Suspended accounts", value: suspendedCount, icon: "⊘" },
  ];

  return (
    <AdminDashboardFrame
      name={user.email.split("@")[0]}
      email={user.email}
      pendingCount={pending.length}
    >
      <div className="workspace-content">
        <div className="page-heading">
          <div>
            <span className="eyebrow">DYNAMIC SKILL-CAST / ADMINISTRATION</span>
            <h1>Platform overview.</h1>
            <p>
              Monitor users, institutions, recruitment activity and platform
              performance.
            </p>
          </div>
        </div>

        {/* PLATFORM STATISTICS */}
        <div className="stats-grid">
          {stats.map((item) => (
            <article className="stat-card" key={item.label}>
              <div className="stat-top">
                <span>{item.label}</span>
                <span className="stat-glyph">{item.icon}</span>
              </div>
              <strong>{item.value.toLocaleString("en-IN")}</strong>
              <small>Live database count</small>
            </article>
          ))}
        </div>

        {/* ADVANCED PLATFORM ANALYTICS */}
        <div id="analytics">
          <AdminAnalytics />
        </div>

        {/* ACCOUNT APPROVALS */}
        <div id="approvals">
          <AdminApprovals />
        </div>

        {/* COLLEGE / RECRUITER PROFILE CHANGE APPROVALS */}
        <div id="profile-change-requests" style={{ marginTop: "24px" }}>
          <AdminProfileChangeRequests />
        </div>

        {/* USER MANAGEMENT */}
        <div id="users" style={{ marginTop: "24px" }}>
          <AdminUsers />
        </div>

        {/* ADMINISTRATOR ACTIVITY LOGS */}
        <div style={{ marginTop: "24px" }}>
          <AdminAuditLog />
        </div>

        {/* COMPLETE PLATFORM NETWORK */}
        <section className="content-card" id="network">
          <div className="card-heading">
            <div>
              <span className="eyebrow">PLATFORM-WIDE DIRECTORY</span>
              <h2>DSC Network</h2>
              <p>
                Complete overview of every registered college, recruiter and
                student on Dynamic Skill-Cast.
              </p>
            </div>
          </div>

          <div className="stats-grid">
            <article className="stat-card">
              <div className="stat-top">
                <span>Institution members</span>
                <span className="stat-glyph">▦</span>
              </div>
              <strong>{institutionStudents.length}</strong>
              <small>Students affiliated with institutions</small>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span>Independent students</span>
                <span className="stat-glyph">♧</span>
              </div>
              <strong>{independentStudents.length}</strong>
              <small>Students without institution membership</small>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span>TPO shortlisted</span>
                <span className="stat-glyph">✓</span>
              </div>
              <strong>{shortlistedMembers}</strong>
              <small>Institution memberships shortlisted</small>
            </article>
          </div>

          {/* COLLEGES */}
          <div className="network-admin-section">
            <div className="card-heading">
              <div>
                <span className="eyebrow">INSTITUTION NETWORK</span>
                <h2>Colleges & TPOs</h2>
                <p>
                  {collegeDirectory.length} registered college / TPO accounts
                </p>
              </div>
            </div>

            {collegeDirectory.length === 0 ? (
              <div className="empty-state">
                No college / TPO accounts registered yet.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>TPO / Account</th>
                      <th>Email</th>
                      <th>Institution</th>
                      <th>Students</th>
                      <th>Shortlisted</th>
                      <th>Account status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {collegeDirectory.map((college) => (
                      <tr key={college.id}>
                        <td>
                          <b>{college.name}</b>
                          {college.headline && (
                            <small>{college.headline}</small>
                          )}
                        </td>
                        <td>{college.email || "—"}</td>
                        <td>{college.institutionName}</td>
                        <td>{college.studentCount}</td>
                        <td>{college.shortlistedCount}</td>
                        <td>
                          {college.isSuspended
                            ? "Suspended"
                            : college.accountStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* RECRUITERS */}
          <div className="network-admin-section">
            <div className="card-heading">
              <div>
                <span className="eyebrow">HIRING NETWORK</span>
                <h2>Registered recruiters</h2>
                <p>{recruiterDirectory.length} recruiter accounts on DSC</p>
              </div>
            </div>

            {recruiterDirectory.length === 0 ? (
              <div className="empty-state">
                No recruiter accounts registered yet.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Recruiter</th>
                      <th>Email</th>
                      <th>Headline</th>
                      <th>Total jobs</th>
                      <th>Active jobs</th>
                      <th>Account status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recruiterDirectory.map((recruiter) => (
                      <tr key={recruiter.id}>
                        <td>
                          <b>{recruiter.name}</b>
                        </td>
                        <td>{recruiter.email || "—"}</td>
                        <td>{recruiter.headline || "—"}</td>
                        <td>{recruiter.totalJobs}</td>
                        <td>{recruiter.activeJobs}</td>
                        <td>
                          {recruiter.isSuspended
                            ? "Suspended"
                            : recruiter.accountStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* INDEPENDENT STUDENTS */}
          <div className="network-admin-section">
            <div className="card-heading">
              <div>
                <span className="eyebrow">INDEPENDENT TALENT</span>
                <h2>Independent students</h2>
                <p>
                  Students who have not joined an institution through an
                  invitation code.
                </p>
              </div>
            </div>

            {independentStudents.length === 0 ? (
              <div className="empty-state">
                No independent students registered.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Email</th>
                      <th>Profile visibility</th>
                      <th>Account status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {independentStudents.map((student) => (
                      <tr key={student.id}>
                        <td>
                          <b>{student.name}</b>
                          {student.headline && (
                            <small>{student.headline}</small>
                          )}
                        </td>
                        <td>{student.email || "—"}</td>
                        <td>
                          {student.isProfilePublic ? "Public" : "Private"}
                        </td>
                        <td>
                          {student.isSuspended
                            ? "Suspended"
                            : student.accountStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* INSTITUTION STUDENTS */}
          <div className="network-admin-section">
            <div className="card-heading">
              <div>
                <span className="eyebrow">INSTITUTION TALENT</span>
                <h2>Institution-affiliated students</h2>
                <p>
                  Students who joined a college / TPO using an institution
                  invitation code.
                </p>
              </div>
            </div>

            {institutionStudents.length === 0 ? (
              <div className="empty-state">
                No institution-affiliated students registered.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Email</th>
                      <th>Institution</th>
                      <th>Batch</th>
                      <th>TPO shortlist</th>
                      <th>Profile visibility</th>
                    </tr>
                  </thead>
                  <tbody>
                    {institutionStudents.map((student) => (
                      <tr key={student.id}>
                        <td>
                          <b>{student.name}</b>
                          {student.headline && (
                            <small>{student.headline}</small>
                          )}
                        </td>
                        <td>{student.email || "—"}</td>
                        <td>
                          {student.affiliations.map((affiliation, index) => (
                            <div key={`${student.id}-${index}`}>
                              {affiliation.name}
                            </div>
                          ))}
                        </td>
                        <td>
                          {student.affiliations.map((affiliation, index) => (
                            <div key={`${student.id}-batch-${index}`}>
                              {affiliation.batchYear || "—"}
                            </div>
                          ))}
                        </td>
                        <td>
                          {student.affiliations.map((affiliation, index) => (
                            <div key={`${student.id}-shortlist-${index}`}>
                              {affiliation.isShortlisted
                                ? "Shortlisted"
                                : "Not shortlisted"}
                            </div>
                          ))}
                        </td>
                        <td>
                          {student.isProfilePublic ? "Public" : "Private"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminDashboardFrame>
  );
}
