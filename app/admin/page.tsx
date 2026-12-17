
import AdminUsers from "@/components/AdminUsers";
import { redirect } from "next/navigation";
import AdminApprovals from "@/components/AdminApprovals";
import AdminDashboardFrame from "@/components/AdminDashboardFrame";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export default async function PlatformAdminPage() {
  const session = await createSupabaseServerClient();
  const { user } = await getCurrentProfile(session);

  if (!user) redirect("/login");

  const allowed = (process.env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

  if (!user.email || !allowed.includes(user.email.toLowerCase())) {
    redirect("/");
  }

  const admin = createSupabaseAdminClient();

  const [
    students,
    recruiters,
    colleges,
    approved,
    pendingCount,
    activeJobs,
    analyses,
    pendingResult,
  ] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "recruiter"),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "college"),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "approved"),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "pending"),
    admin.from("jobs").select("id", { count: "exact", head: true }).eq("is_active", true),
    admin.from("repository_analyses").select("id", { count: "exact", head: true }),
    admin.from("profiles")
      .select("id,full_name,role,created_at")
      .eq("account_status", "pending")
      .order("created_at", { ascending: true }),
  ]);

  const results = [
    students, recruiters, colleges, approved,
    pendingCount, activeJobs, analyses, pendingResult,
  ];

  if (results.some((result) => result.error)) {
    throw new Error("Unable to load administrator dashboard data.");
  }

  const pending = pendingResult.data || [];
  const ids = pending.map((item) => item.id);

  const { data: contacts, error: contactsError } = ids.length
    ? await admin.from("profile_contacts")
        .select("user_id,email")
        .in("user_id", ids)
    : { data: [], error: null };

  if (contactsError) {
    throw new Error("Unable to load pending account contact details.");
  }

  const emailById = new Map(
    (contacts || []).map((item) => [item.user_id, item.email])
  );

  const pendingWithEmail = pending.map((item) => ({
    ...item,
    email: emailById.get(item.id) || "",
  }));

  const stats = [
    { label: "Total students", value: students.count ?? 0, icon: "♧" },
    { label: "Total recruiters", value: recruiters.count ?? 0, icon: "▤" },
    { label: "Total colleges", value: colleges.count ?? 0, icon: "▦" },
    { label: "Approved accounts", value: approved.count ?? 0, icon: "✓" },
    { label: "Pending accounts", value: pendingCount.count ?? 0, icon: "◷" },
    { label: "Active job postings", value: activeJobs.count ?? 0, icon: "▣" },
    { label: "Repository analyses", value: analyses.count ?? 0, icon: "⌘" },
  ];

  return (
    <AdminDashboardFrame
      name={user.email.split("@")[0]}
      email={user.email}
      pendingCount={pendingCount.count ?? 0}
    >
      <div className="workspace-content">

        <div className="page-heading">
          <div>
            <span className="eyebrow">DYNAMIC SKILL-CAST / ADMINISTRATION</span>
            <h1>Platform overview.</h1>
            <p>Monitor users, recruitment activity and platform performance.</p>
          </div>
        </div>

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

        <div id="approvals">
          <AdminApprovals pending={pendingWithEmail} />
        </div>

        <div id="users" style={{ marginTop: "24px"}}>
          <AdminUsers />
        </div>

      </div>
    </AdminDashboardFrame>
  );
}
