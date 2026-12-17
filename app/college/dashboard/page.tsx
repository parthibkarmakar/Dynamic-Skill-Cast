import { redirect } from "next/navigation";
import DashboardFrame from "@/components/DashboardFrame";
import CollegeWorkspace from "@/components/CollegeWorkspace";
import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export default async function CollegeDashboard() {
  const session = await createSupabaseServerClient();
  const { user, profile } = await getCurrentProfile(session);
  if (!user) redirect("/login");
  if (!profile) redirect("/signup");
  if (profile.is_suspended) redirect("/account-suspended");
  if (profile.account_status !== "approved") redirect("/pending");
  if (profile.role !== "college") redirect(profile.role === "recruiter" ? "/recruiter/dashboard" : "/student/dashboard");

  let institution = null;
  let students: any[] = [];
  const admin = createSupabaseAdminClient();
  const { data: createdInstitution } = await admin.from("institutions")
    .select("id,name,invite_code").eq("owner_id", user.id).maybeSingle();
  institution = createdInstitution;

  if (createdInstitution) {
    const { data: members } = await admin.from("institution_members")
      .select("student_id,joined_at,batch_year").eq("institution_id", createdInstitution.id);
    const ids = (members || []).map((member) => member.student_id);
    const [{ data: profiles }, { data: contacts }, { data: analyses }] = await Promise.all([
      ids.length ? admin.from("profiles").select("id,full_name").in("id", ids) : Promise.resolve({ data: [] as any[] }),
      ids.length ? admin.from("profile_contacts").select("user_id,email").in("user_id", ids) : Promise.resolve({ data: [] as any[] }),
      ids.length ? admin.from("repository_analyses").select("user_id,readiness_score").in("user_id", ids) : Promise.resolve({ data: [] as any[] }),
    ]);
    const profileById = new Map((profiles || []).map((item: any) => [item.id, item]));
    const emailById = new Map((contacts || []).map((item: any) => [item.user_id, item.email]));
    students = (members || []).map((member: any) => {
      const scores = (analyses || []).filter((analysis: any) => analysis.user_id === member.student_id).map((analysis: any) => analysis.readiness_score || 0);
      const student = profileById.get(member.student_id);
      return {
        id: member.student_id,
        full_name: student?.full_name || "Student",
        email: emailById.get(member.student_id) || "",
        joined_at: member.joined_at,
        batch_year: member.batch_year,
        analysis_count: scores.length,
        avg_score: scores.length ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : 0,
      };
    });
  }

  return <DashboardFrame role="college" name={profile.full_name || user.email || "College / TPO"} email={user.email}>
    <CollegeWorkspace institution={institution} students={students}/>
  </DashboardFrame>;
}
