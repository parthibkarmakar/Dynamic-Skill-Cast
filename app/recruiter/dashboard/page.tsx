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

  if (!user.email_confirmed_at) {
    redirect("/login?auth=email_verification_required");
  }

  if (!profile) redirect("/signup");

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

  // Load recruiter-owned jobs and eligible public student profiles.
  const [
    { data: jobs, error: jobsError },
    { data: collegeProfiles, error: collegesError },
    { data: institutions, error: institutionsError },
    { data: publicStudentProfiles, error: studentsError },
  ] = await Promise.all([
    session
      .from("jobs")
      .select("id,title,required_skills,is_active,created_at")
      .eq("recruiter_id", user.id)
      .order("created_at", { ascending: false }),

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
      .from("profiles")
      .select("id,full_name,headline,is_profile_public")
      .eq("role", "student")
      .eq("account_status", "approved")
      .eq("is_suspended", false)
      .eq("is_profile_public", true),
  ]);

  if (jobsError || collegesError || institutionsError || studentsError) {
    console.error("Recruiter dashboard data loading failed:", {
      jobsError,
      collegesError,
      institutionsError,
      studentsError,
    });

    throw new Error("Unable to load recruiter dashboard data.");
  }

  // Load recent analyses only for currently eligible public students.
  const publicStudentIds = (publicStudentProfiles || []).map(
    (student) => student.id
  );

  const { data: recentAnalyses, error: recentAnalysesError } =
    publicStudentIds.length
      ? await admin
          .from("repository_analyses")
          .select(
            "id,user_id,repo_full_name,readiness_score,skills,created_at"
          )
          .in("user_id", publicStudentIds)
          .order("created_at", { ascending: false })
          .limit(60)
      : { data: [] as any[], error: null };

  if (recentAnalysesError) {
    console.error(
      "Recruiter recent assessment loading failed:",
      recentAnalysesError
    );

    throw new Error("Unable to load candidate assessment data.");
  }

  // Keep the latest assessment for each eligible public student.
  const candidateById = new Map<string, any>();

  for (const analysis of recentAnalyses || []) {
    if (!candidateById.has(analysis.user_id)) {
      candidateById.set(analysis.user_id, analysis);
    }
  }

  // Load saved shortlist records for this recruiter.
  const { data: savedRows, error: savedRowsError } = await admin
    .from("shortlists")
    .select("id,student_id,job_id,status,created_at")
    .eq("recruiter_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (savedRowsError) {
    console.error("Recruiter shortlist loading failed:", savedRowsError);

    throw new Error("Unable to load saved candidates.");
  }

  const savedStudentIds = [
    ...new Set((savedRows || []).map((item) => item.student_id)),
  ];

  const savedJobIds = [
    ...new Set((savedRows || []).map((item) => item.job_id)),
  ];

  // Only return names for students who are still eligible and public.
  const eligibleSavedStudentIds = savedStudentIds.filter((id) =>
    publicStudentIds.includes(id)
  );

  const [{ data: savedProfiles, error: savedProfilesError }, { data: savedJobs, error: savedJobsError }] =
    await Promise.all([
      eligibleSavedStudentIds.length
        ? admin
            .from("profiles")
            .select("id,full_name")
            .in("id", eligibleSavedStudentIds)
            .eq("role", "student")
            .eq("account_status", "approved")
            .eq("is_suspended", false)
            .eq("is_profile_public", true)
        : Promise.resolve({ data: [] as any[], error: null }),

      savedJobIds.length
        ? admin
            .from("jobs")
            .select("id,title")
            .in("id", savedJobIds)
            .eq("recruiter_id", user.id)
        : Promise.resolve({ data: [] as any[], error: null }),
    ]);

  if (savedProfilesError || savedJobsError) {
    console.error("Recruiter shortlist details loading failed:", {
      savedProfilesError,
      savedJobsError,
    });

    throw new Error("Unable to load shortlist details.");
  }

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

  // Hide stale shortlist entries if a student has become private,
  // suspended, rejected, or otherwise ineligible.
  const shortlisted = (savedRows || [])
    .filter((item) => nameById.has(item.student_id))
    .map((item) => ({
      ...item,
      student_name: nameById.get(item.student_id) || "Student",
      job_title:
        titleById.get(item.job_id) || "Role no longer available",
    }));

  // Build the approved College / TPO directory.
  const institutionByOwner = new Map(
    (institutions || []).map((item) => [
      item.owner_id,
      item,
    ])
  );

  const institutionIds = (institutions || []).map(
    (item) => item.id
  );

  const { data: membershipsForCounts, error: membershipError } =
    institutionIds.length
      ? await admin
          .from("institution_members")
          .select("institution_id,student_id,is_shortlisted")
          .in("institution_id", institutionIds)
      : { data: [] as any[], error: null };

  if (membershipError) {
    console.error("Institution directory loading failed:", membershipError);

    throw new Error("Unable to load institution directory.");
  }

  // Count only eligible students in institution statistics.
  const publicStudentIdSet = new Set(publicStudentIds);

  const memberCounts = new Map<
    string,
    { students: number; shortlisted: number }
  >();

  for (const member of membershipsForCounts || []) {
    if (!publicStudentIdSet.has(member.student_id)) continue;

    const current = memberCounts.get(member.institution_id) || {
      students: 0,
      shortlisted: 0,
    };

    current.students += 1;

    if (member.is_shortlisted) {
      current.shortlisted += 1;
    }

    memberCounts.set(member.institution_id, current);
  }

  const collegeDirectory = (collegeProfiles || []).map((college) => {
    const institution: any = institutionByOwner.get(college.id);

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
  });

  // Independent students have no institution membership.
  const { data: allMemberships, error: allMembershipsError } =
    publicStudentIds.length
      ? await admin
          .from("institution_members")
          .select("student_id")
          .in("student_id", publicStudentIds)
      : { data: [] as any[], error: null };

  if (allMembershipsError) {
    console.error("Student membership lookup failed:", allMembershipsError);

    throw new Error("Unable to load student affiliation data.");
  }

  const affiliatedStudentIds = new Set(
    (allMemberships || []).map((item) => item.student_id)
  );

  const independentProfiles = (publicStudentProfiles || []).filter(
    (student) => !affiliatedStudentIds.has(student.id)
  );

  const independentIds = independentProfiles.map(
    (student) => student.id
  );

  const { data: independentAnalyses, error: independentAnalysesError } =
    independentIds.length
      ? await admin
          .from("repository_analyses")
          .select(
            "id,user_id,repo_full_name,readiness_score,skills,created_at"
          )
          .in("user_id", independentIds)
          .order("created_at", { ascending: false })
      : { data: [] as any[], error: null };

  if (independentAnalysesError) {
    console.error(
      "Independent student assessment loading failed:",
      independentAnalysesError
    );

    throw new Error("Unable to load independent student assessments.");
  }

  const latestAnalysisByStudent = new Map<string, any>();
  const assessmentCounts = new Map<string, number>();

  for (const analysis of independentAnalyses || []) {
    assessmentCounts.set(
      analysis.user_id,
      (assessmentCounts.get(analysis.user_id) || 0) + 1
    );

    if (!latestAnalysisByStudent.has(analysis.user_id)) {
      latestAnalysisByStudent.set(analysis.user_id, analysis);
    }
  }

  const independentStudents = independentProfiles
    .filter((student) => latestAnalysisByStudent.has(student.id))
    .map((student) => {
      const analysis = latestAnalysisByStudent.get(student.id);

      return {
        id: student.id,
        name: student.full_name || "Student",
        headline: student.headline || "",
        repository: analysis.repo_full_name || "",
        readinessScore: analysis.readiness_score ?? null,
        skills: Array.isArray(analysis.skills)
          ? analysis.skills.slice(0, 8)
          : [],
        assessmentCount: assessmentCounts.get(student.id) || 0,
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