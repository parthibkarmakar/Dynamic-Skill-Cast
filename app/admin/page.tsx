import { redirect } from "next/navigation";
import AdminApprovals from "@/components/AdminApprovals";
import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export default async function PlatformAdminPage() {
  const session = await createSupabaseServerClient();
  const { user } = await getCurrentProfile(session);
  if (!user) redirect("/login");

  const allowed = (process.env.PLATFORM_ADMIN_EMAILS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!user.email || !allowed.includes(user.email.toLowerCase())) redirect("/");

  const admin = createSupabaseAdminClient();
  const { data: pending } = await admin.from("profiles")
    .select("id,full_name,role,created_at")
    .eq("account_status", "pending")
    .order("created_at", { ascending: true });
  const ids = (pending || []).map((item) => item.id);
  const { data: contacts } = ids.length
    ? await admin.from("profile_contacts").select("user_id,email").in("user_id", ids)
    : { data: [] };
  const emailById = new Map((contacts || []).map((item) => [item.user_id, item.email]));
  const pendingWithEmail = (pending || []).map((item) => ({ ...item, email: emailById.get(item.id) || "" }));

  return <div className="dashboard-layout"><main className="dashboard-main"><div className="workspace-content">
    <div className="page-heading"><div><span className="eyebrow">DYNAMIC SKILL-CAST</span><h1>Platform administration.</h1><p>Review account requests and manage access.</p></div></div>
    <AdminApprovals pending={pendingWithEmail}/>
  </div></main></div>;
}
