
import { redirect } from "next/navigation";
import DashboardFrame from "@/components/DashboardFrame";
import StudentWorkspace from "@/components/StudentWorkspace";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function StudentDashboard() {
  const supabase = await createSupabaseServerClient();

  const { user, profile } = await getCurrentProfile(supabase);

  if (!user) redirect("/login");
  if (!profile) redirect("/signup");

  if (profile.is_suspended) redirect("/account-suspended");
  if (profile.account_status !== "approved") redirect("/pending");

  if (profile.role !== "student") {
    redirect(
      profile.role === "college"
        ? "/college/dashboard"
        : "/recruiter/dashboard"
    );
  }

  let connection: any = null;
  let analyses: any[] = [];
  let institution: any = null;
  let joinRequest: any = null;

  try {
    const admin = createSupabaseAdminClient();

    const [
      { data: githubConnection, error: githubError },
      { data: repositoryAnalyses, error: analysesError },
      { data: membership, error: membershipError },
      { data: latestRequest, error: requestError },
    ] = await Promise.all([
      admin
        .from("github_connections")
        .select("github_user_login,installation_id")
        .eq("user_id", user.id)
        .maybeSingle(),

      admin
        .from("repository_analyses")
        .select(
          "id,repo_full_name,readiness_score,summary,skills,analysis,created_at"
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(12),

      admin
        .from("institution_members")
        .select("institutions(name)")
        .eq("student_id", user.id)
        .maybeSingle(),

      admin
        .from("institution_join_requests")
        .select(
          "id,status,batch_year,created_at,reviewed_at,rejection_reason,institutions(name)"
        )
        .eq("student_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (githubError) throw githubError;
    if (analysesError) throw analysesError;
    if (membershipError) throw membershipError;
    if (requestError) throw requestError;

    connection = githubConnection;
    analyses = repositoryAnalyses || [];
    institution = membership?.institutions || null;
    joinRequest = latestRequest || null;
  } catch (error) {
    console.error("Student dashboard data loading failed:", error);
  }

  return (
    <DashboardFrame
      role="student"
      name={profile.full_name || user.email || "Student"}
      email={user.email}
    >
      <StudentWorkspace
        name={profile.full_name || "Student"}
        githubLogin={connection?.github_user_login}
        installationId={connection?.installation_id}
        initialAnalyses={analyses}
        institution={institution}
        joinRequest={joinRequest}
        isProfilePublic={Boolean(profile.is_profile_public)}
        isAnalysisPublic={Boolean(profile.is_analysis_public)}
      />
    </DashboardFrame>
  );
}
