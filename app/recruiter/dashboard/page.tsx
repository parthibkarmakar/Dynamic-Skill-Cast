
import { redirect } from "next/navigation";
import DashboardFrame from "@/components/DashboardFrame";
import RecruiterWorkspace from "@/components/RecruiterWorkspace";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function RecruiterDashboard() {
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

  if (profile.role !== "recruiter") {
    redirect(
      profile.role === "college"
        ? "/college/dashboard"
        : "/student/dashboard"
    );
  }

  if (profile.account_status !== "approved") {
    redirect("/organization-application");
  }

  const admin = createSupabaseAdminClient();

  const [
    { data: jobs },
    { data: recentAnalyses },
    { data: collegeProfiles },
    { data: institutions },
    { data: allMemberships },
    { data: publicStudentProfiles },
  ] = await Promise.all([
    session
      .from("jobs")
      .select("id,title,required_skills,is_active,created_at")
      .eq("recruiter_id", user.id)
      .order("created_at", { ascending: false }),

    session
      .from("repository_analyses")
      .select(
        "id,user_id,repo_full_name,readiness_score,skills,created_at,profiles!inner(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(60),

    admin
      .from("profiles")
      .select("id,full_name,headline")
      .eq("role", "college")
      .eq("account_status", "approved")
      .eq("is_suspended", false),

    admin
      .from("institutions")
      .select("id,name,owner_id"),

    admin
      .from("institution_members")
      .select("student_id"),

    admin
      .from("profiles")
      .select("id,full_name,headline,is_profile_public")
      .eq("role", "student")
      .eq("account_status", "approved")
      .eq("is_suspended", false)
      .eq("is_profile_public", true),
  ]);

  const candidateById = new Map<string, any>();

  for (const analysis of recentAnalyses || []) {
    if (!candidateById.has(analysis.user_id)) {
      candidateById.set(analysis.user_id, analysis);
    }
  }

  // Existing recruiter candidate shortlist.
  const { data: savedRows } = await admin
    .from("shortlists")
    .select("id,student_id,job_id,status,created_at")
    .eq("recruiter_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  const studentIds = [
    ...new Set((savedRows || []).map((item) => item.student_id)),
  ];

  const jobIds = [
    ...new Set((savedRows || []).map((item) => item.job_id)),
  ];

  const [{ data: savedProfiles }, { data: savedJobs }] =
    await Promise.all([
      studentIds.length
        ? admin
            .from("profiles")
            .select("id,full_name")
            .in("id", studentIds)
        : Promise.resolve({ data: [] as any[] }),

      jobIds.length
        ? admin
            .from("jobs")
            .select("id,title")
            .in("id", jobIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);

  const nameById = new Map(
    (savedProfiles || []).map((item) => [
      item.id,
      item.full_name,
    ])
  );

  const titleById = new Map(
    (savedJobs || []).map((item) => [
      item.id,
      item.title,
    ])
  );

  const shortlisted = (savedRows || []).map((item) => ({
    ...item,
    student_name:
      nameById.get(item.student_id) || "Student",
    job_title:
      titleById.get(item.job_id) ||
      "Role no longer available",
  }));

  // Build the approved college / TPO directory.
  const institutionByOwner = new Map(
    (institutions || []).map((item) => [
      item.owner_id,
      item,
    ])
  );

  const institutionIds = (institutions || []).map(
    (item) => item.id
  );

  const { data: membershipsForCounts } =
    institutionIds.length
      ? await admin
          .from("institution_members")
          .select(
            "institution_id,student_id,is_shortlisted"
          )
          .in("institution_id", institutionIds)
      : { data: [] as any[] };

  const memberCounts = new Map<
    string,
    { students: number; shortlisted: number }
  >();

  for (const member of membershipsForCounts || []) {
    const current = memberCounts.get(
      member.institution_id
    ) || {
      students: 0,
      shortlisted: 0,
    };

    current.students += 1;

    if (member.is_shortlisted) {
      current.shortlisted += 1;
    }

    memberCounts.set(member.institution_id, current);
  }

  const collegeDirectory = (collegeProfiles || []).map(
    (college) => {
      const institution: any = institutionByOwner.get(
        college.id
      );

      const counts = institution
        ? memberCounts.get(institution.id)
        : undefined;

      return {
        id: college.id,
        tpoName: college.full_name || "College / TPO",
        headline: college.headline || "",
        institutionName:
          institution?.name || "Workspace not created",
        studentCount: counts?.students || 0,
        shortlistedCount: counts?.shortlisted || 0,
      };
    }
  );

  // Independent students have no institution_members row.
  const affiliatedStudentIds = new Set(
    (allMemberships || []).map(
      (item) => item.student_id
    )
  );

  const independentProfiles = (
    publicStudentProfiles || []
  ).filter(
    (student) =>
      !affiliatedStudentIds.has(student.id)
  );

  const independentIds = independentProfiles.map(
    (student) => student.id
  );

  const { data: independentAnalyses } =
    independentIds.length
      ? await admin
          .from("repository_analyses")
          .select(
            "id,user_id,repo_full_name,readiness_score,skills,created_at"
          )
          .in("user_id", independentIds)
          .order("created_at", { ascending: false })
      : { data: [] as any[] };

  const latestAnalysisByStudent = new Map<
    string,
    any
  >();

  const assessmentCounts = new Map<
    string,
    number
  >();

  for (const analysis of independentAnalyses || []) {
    assessmentCounts.set(
      analysis.user_id,
      (assessmentCounts.get(analysis.user_id) || 0) + 1
    );

    if (
      !latestAnalysisByStudent.has(analysis.user_id)
    ) {
      latestAnalysisByStudent.set(
        analysis.user_id,
        analysis
      );
    }
  }

  const independentStudents = independentProfiles
    .filter((student) =>
      latestAnalysisByStudent.has(student.id)
    )
    .map((student) => {
      const analysis = latestAnalysisByStudent.get(
        student.id
      );

      return {
        id: student.id,
        name: student.full_name || "Student",
        headline: student.headline || "",
        repository: analysis.repo_full_name || "",
        readinessScore:
          analysis.readiness_score ?? null,
        skills: Array.isArray(analysis.skills)
          ? analysis.skills.slice(0, 8)
          : [],
        assessmentCount:
          assessmentCounts.get(student.id) || 0,
      };
    });

  return (
    <DashboardFrame
      role="recruiter"
      name={profile.full_name || user.email || "Recruiter"}
      email={user.email}
    >
      <RecruiterWorkspace
        jobs={jobs || []}
        candidates={[...candidateById.values()]}
        shortlisted={shortlisted}
        collegeDirectory={collegeDirectory}
        independentStudents={independentStudents}
      />
    </DashboardFrame>
  );
}
