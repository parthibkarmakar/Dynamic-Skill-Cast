import { redirect } from "next/navigation";
import DashboardFrame from "@/components/DashboardFrame";
import RecruiterWorkspace from "@/components/RecruiterWorkspace";
import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export default async function RecruiterDashboard() {
  const session = await createSupabaseServerClient();
  const { user, profile } = await getCurrentProfile(session);
  if (!user) redirect("/login");
  if (!profile) redirect("/signup");
  if (profile.is_suspended) redirect("/account-suspended");
  if (profile.account_status !== "approved") redirect("/pending");
  if (profile.role !== "recruiter") redirect(profile.role === "college" ? "/college/dashboard" : "/student/dashboard");

  const [{ data: jobs }, { data: recentAnalyses }] = await Promise.all([
    session.from("jobs").select("id,title,required_skills,is_active,created_at").eq("recruiter_id", user.id).order("created_at", { ascending: false }),
    session.from("repository_analyses").select("id,user_id,repo_full_name,readiness_score,skills,created_at,profiles!inner(full_name)").order("created_at", { ascending: false }).limit(60),
  ]);
  const candidateById = new Map<string, any>();
  for (const analysis of recentAnalyses || []) if (!candidateById.has(analysis.user_id)) candidateById.set(analysis.user_id, analysis);

  const admin = createSupabaseAdminClient();
  const { data: savedRows } = await admin.from("shortlists")
    .select("id,student_id,job_id,status,created_at")
    .eq("recruiter_id", user.id).order("created_at", { ascending: false }).limit(100);
  const studentIds = [...new Set((savedRows || []).map((item) => item.student_id))];
  const jobIds = [...new Set((savedRows || []).map((item) => item.job_id))];
  const [{ data: savedProfiles }, { data: savedJobs }] = await Promise.all([
    studentIds.length ? admin.from("profiles").select("id,full_name").in("id", studentIds) : Promise.resolve({ data: [] as any[] }),
    jobIds.length ? admin.from("jobs").select("id,title").in("id", jobIds) : Promise.resolve({ data: [] as any[] }),
  ]);
  const nameById = new Map((savedProfiles || []).map((item) => [item.id, item.full_name]));
  const titleById = new Map((savedJobs || []).map((item) => [item.id, item.title]));
  const shortlisted = (savedRows || []).map((item) => ({
    ...item,
    student_name: nameById.get(item.student_id) || "Student",
    job_title: titleById.get(item.job_id) || "Role no longer available",
  }));

  return <DashboardFrame role="recruiter" name={profile.full_name || user.email || "Recruiter"} email={user.email}>
    <RecruiterWorkspace jobs={jobs || []} candidates={[...candidateById.values()]} shortlisted={shortlisted}/>
  </DashboardFrame>;
}
