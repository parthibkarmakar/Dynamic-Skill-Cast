
import { redirect } from "next/navigation";
import DashboardFrame from "@/components/DashboardFrame";
import CollegeWorkspace from "@/components/CollegeWorkspace";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function CollegeDashboard() {
  const session = await createSupabaseServerClient();
  const { user, profile } = await getCurrentProfile(session);

  if (!user) redirect("/login");
  if (!profile) redirect("/signup");

  if (!user.email_confirmed_at) {
    redirect("/login?auth=email_verification_required");
  }

  if (
    profile.is_suspended ||
    profile.account_status === "suspended"
  ) {
    redirect("/account-suspended");
  }

  if (profile.role !== "college") {
    redirect(
      profile.role === "recruiter"
        ? "/recruiter/dashboard"
        : "/student/dashboard"
    );
  }

  if (profile.account_status !== "approved") {
    redirect("/organization-application");
  }

  const admin = createSupabaseAdminClient();

  let institution: any = null;
  let students: any[] = [];
  let pendingRequests: any[] = [];

  // Load this TPO's institution.
  const {
    data: createdInstitution,
    error: institutionError,
  } = await admin
    .from("institutions")
    .select("id,name,invite_code")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (institutionError) throw institutionError;

  institution = createdInstitution;

  if (createdInstitution) {
    // Load existing institution members.
    const {
      data: members,
      error: membersError,
    } = await admin
      .from("institution_members")
      .select(
        "student_id,joined_at,batch_year,is_shortlisted,shortlisted_at"
      )
      .eq("institution_id", createdInstitution.id);

    if (membersError) throw membersError;

    const memberIds = (members || []).map(
      (member) => member.student_id
    );

    if (memberIds.length > 0) {
      const [
        { data: studentProfiles, error: profilesError },
        { data: contacts, error: contactsError },
      ] = await Promise.all([
        admin
          .from("profiles")
          .select("id,full_name,is_analysis_public")
          .in("id", memberIds)
          .eq("role", "student")
          .eq("account_status", "approved")
          .eq("is_suspended", false),

        admin
          .from("profile_contacts")
          .select("user_id,email")
          .in("user_id", memberIds),
      ]);

      if (profilesError || contactsError) {
        throw new Error(
          "Unable to load institution student information."
        );
      }

      const profileById = new Map(
        (studentProfiles || []).map((item) => [
          item.id,
          item,
        ])
      );

      const emailById = new Map(
        (contacts || []).map((item) => [
          item.user_id,
          item.email,
        ])
      );

      // Only retrieve assessments explicitly shared by students.
      const sharingStudentIds = (studentProfiles || [])
        .filter(
          (student) => student.is_analysis_public === true
        )
        .map((student) => student.id);

      let analyses: any[] = [];

      if (sharingStudentIds.length > 0) {
        const {
          data: sharedAnalyses,
          error: analysesError,
        } = await admin
          .from("repository_analyses")
          .select("user_id,readiness_score")
          .in("user_id", sharingStudentIds);

        if (analysesError) {
          throw new Error(
            "Unable to load shared student assessment information."
          );
        }

        analyses = sharedAnalyses || [];
      }

      const analysesByStudent = new Map<string, number[]>();

      for (const analysis of analyses) {
        const current =
          analysesByStudent.get(analysis.user_id) || [];

        current.push(analysis.readiness_score || 0);

        analysesByStudent.set(
          analysis.user_id,
          current
        );
      }

      students = (members || [])
        .filter((member) =>
          profileById.has(member.student_id)
        )
        .map((member) => {
          const student: any = profileById.get(
            member.student_id
          );

          const analysisShared =
            student.is_analysis_public === true;

          const scores = analysisShared
            ? analysesByStudent.get(member.student_id) || []
            : [];

          return {
            id: member.student_id,
            full_name: student.full_name || "Student",
            email: emailById.get(member.student_id) || "",
            joined_at: member.joined_at,
            batch_year: member.batch_year,

            analysis_shared: analysisShared,
            analysis_count: analysisShared
              ? scores.length
              : null,

            avg_score:
              analysisShared && scores.length > 0
                ? Math.round(
                    scores.reduce(
                      (total, score) => total + score,
                      0
                    ) / scores.length
                  )
                : null,

            is_shortlisted: member.is_shortlisted,
            shortlisted_at: member.shortlisted_at,
          };
        });

    }

    // Load pending join requests for this institution only.
    const {
      data: requests,
      error: requestsError,
    } = await admin
      .from("institution_join_requests")
      .select("id,student_id,batch_year,created_at")
      .eq("institution_id", createdInstitution.id)
      .eq("status", "pending")
      .order("created_at", { ascending: true });

    if (requestsError) throw requestsError;

    const requestStudentIds = (requests || []).map(
      (request) => request.student_id
    );

    if (requestStudentIds.length > 0) {
      const [
        { data: applicantProfiles, error: applicantProfilesError },
        { data: applicantContacts, error: applicantContactsError },
        { data: academicProfiles, error: academicProfilesError },
      ] = await Promise.all([
        admin
          .from("profiles")
          .select("id,full_name")
          .in("id", requestStudentIds)
          .eq("role", "student")
          .eq("account_status", "approved")
          .eq("is_suspended", false),

        admin
          .from("profile_contacts")
          .select("user_id,email")
          .in("user_id", requestStudentIds),

        admin
          .from("student_academic_profiles")
          .select(
            "user_id,institution_name,degree,department,university_roll_number,registration_number,graduation_year"
          )
          .in("user_id", requestStudentIds),
      ]);

      if (
        applicantProfilesError ||
        applicantContactsError ||
        academicProfilesError
      ) {
        throw new Error(
          "Unable to load institution applicant information."
        );
      }

      const applicantById = new Map(
        (applicantProfiles || []).map((item) => [
          item.id,
          item,
        ])
      );

      const applicantEmailById = new Map(
        (applicantContacts || []).map((item) => [
          item.user_id,
          item.email,
        ])
      );

      const academicById = new Map(
        (academicProfiles || []).map((item) => [
          item.user_id,
          item,
        ])
      );

      pendingRequests = (requests || [])
        .filter((request) =>
          applicantById.has(request.student_id)
        )
        .map((request) => {
          const applicant: any = applicantById.get(
            request.student_id
          );

          const academic: any =
            academicById.get(request.student_id) || {};

          return {
            id: request.id,
            student_id: request.student_id,
            full_name: applicant.full_name || "Student",
            email:
              applicantEmailById.get(request.student_id) || "",
            batch_year: request.batch_year,
            created_at: request.created_at,

            institution_name:
              academic.institution_name || "",
            degree: academic.degree || "",
            department: academic.department || "",
            university_roll_number:
              academic.university_roll_number || "",
            registration_number:
              academic.registration_number || "",
            graduation_year:
              academic.graduation_year || null,
          };
        });
    }
  }

  // Load approved, active recruiters across DSC.
  const {
    data: recruiterProfiles,
    error: recruitersError,
  } = await admin
    .from("profiles")
    .select("id,full_name,headline")
    .eq("role", "recruiter")
    .eq("account_status", "approved")
    .eq("is_suspended", false)
    .order("full_name", { ascending: true });

  if (recruitersError) throw recruitersError;

  const recruiterIds = (recruiterProfiles || []).map(
    (recruiter) => recruiter.id
  );

  const { data: activeJobs, error: jobsError } =
    recruiterIds.length
      ? await admin
          .from("jobs")
          .select(
            "id,recruiter_id,title,required_skills,location,employment_type"
          )
          .eq("is_active", true)
          .in("recruiter_id", recruiterIds)
          .order("created_at", { ascending: false })
      : { data: [], error: null };

  if (jobsError) throw jobsError;

  const jobsByRecruiter = new Map<string, any[]>();

  for (const job of activeJobs || []) {
    const current =
      jobsByRecruiter.get(job.recruiter_id) || [];

    current.push(job);

    jobsByRecruiter.set(job.recruiter_id, current);
  }

  const recruiterDirectory = (
    recruiterProfiles || []
  ).map((recruiter) => {
    const recruiterJobs =
      jobsByRecruiter.get(recruiter.id) || [];

    const hiringDomains = [
      ...new Set(
        recruiterJobs.flatMap((job) =>
          Array.isArray(job.required_skills)
            ? job.required_skills
            : []
        )
      ),
    ].slice(0, 12);

    return {
      id: recruiter.id,
      name: recruiter.full_name || "Recruiter",
      headline: recruiter.headline || "",
      activeJobs: recruiterJobs.length,
      hiringDomains,
      jobs: recruiterJobs.map((job) => ({
        id: job.id,
        title: job.title,
        requiredSkills: job.required_skills || [],
        location: job.location || "",
        employmentType: job.employment_type || "",
      })),
    };
  });

  return (
    <DashboardFrame
      role="college"
      name={profile.full_name || user.email || "College / TPO"}
      email={user.email}
    >
      <CollegeWorkspace
        institution={institution}
        students={students}
        pendingRequests={pendingRequests}
        recruiterDirectory={recruiterDirectory}
      />
    </DashboardFrame>
  );
}
