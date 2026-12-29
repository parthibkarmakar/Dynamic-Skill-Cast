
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

  // Load this TPO's institution.
  const { data: createdInstitution, error: institutionError } =
    await admin
      .from("institutions")
      .select("id,name,invite_code")
      .eq("owner_id", user.id)
      .maybeSingle();

  if (institutionError) throw institutionError;

  institution = createdInstitution;

  // Load institution students and their assessment information.
  if (createdInstitution) {
    const { data: members, error: membersError } = await admin
      .from("institution_members")
      .select(
        "student_id,joined_at,batch_year,is_shortlisted,shortlisted_at"
      )
      .eq("institution_id", createdInstitution.id);

    if (membersError) throw membersError;

    const ids = (members || []).map((member) => member.student_id);

    const [
      { data: studentProfiles, error: profilesError },
      { data: contacts, error: contactsError },
      { data: analyses, error: analysesError },
    ] = await Promise.all([
      ids.length
        ? admin
            .from("profiles")
            .select("id,full_name")
            .in("id", ids)
        : Promise.resolve({ data: [] as any[], error: null }),

      ids.length
        ? admin
            .from("profile_contacts")
            .select("user_id,email")
            .in("user_id", ids)
        : Promise.resolve({ data: [] as any[], error: null }),

      ids.length
        ? admin
            .from("repository_analyses")
            .select("user_id,readiness_score")
            .in("user_id", ids)
        : Promise.resolve({ data: [] as any[], error: null }),
    ]);

    if (profilesError || contactsError || analysesError) {
      throw new Error("Unable to load institution student information.");
    }

    const profileById = new Map(
      (studentProfiles || []).map((item) => [item.id, item])
    );

    const emailById = new Map(
      (contacts || []).map((item) => [item.user_id, item.email])
    );

    students = (members || []).map((member) => {
      const scores = (analyses || [])
        .filter((analysis) => analysis.user_id === member.student_id)
        .map((analysis) => analysis.readiness_score || 0);

      const student: any = profileById.get(member.student_id);

      return {
        id: member.student_id,
        full_name: student?.full_name || "Student",
        email: emailById.get(member.student_id) || "",
        joined_at: member.joined_at,
        batch_year: member.batch_year,
        analysis_count: scores.length,
        avg_score: scores.length
          ? Math.round(
              scores.reduce((a, b) => a + b, 0) / scores.length
            )
          : 0,
        is_shortlisted: member.is_shortlisted,
        shortlisted_at: member.shortlisted_at,
      };
    });
  }

  // Load approved, non-suspended recruiters across DSC.
  const { data: recruiterProfiles, error: recruitersError } =
    await admin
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

  // Only active job openings are shown to TPOs.
  const { data: activeJobs, error: jobsError } = recruiterIds.length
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
    const current = jobsByRecruiter.get(job.recruiter_id) || [];
    current.push(job);
    jobsByRecruiter.set(job.recruiter_id, current);
  }

  const recruiterDirectory = (recruiterProfiles || []).map(
    (recruiter) => {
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
    }
  );

  return (
    <DashboardFrame
      role="college"
      name={profile.full_name || user.email || "College / TPO"}
      email={user.email}
    >
      <CollegeWorkspace
        institution={institution}
        students={students}
        recruiterDirectory={recruiterDirectory}
      />
    </DashboardFrame>
  );
}
