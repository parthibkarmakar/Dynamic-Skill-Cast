
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function PendingPage() {
  const supabase = await createSupabaseServerClient();
  const { user, profile } = await getCurrentProfile(supabase);

  if (!user) {
    redirect("/login");
  }

  if (!user.email_confirmed_at) {
    redirect("/login?error=email_verification_required");
  }

  if (!profile) {
    redirect("/signup");
  }

  // Block all suspended accounts.
  if (
    profile.is_suspended ||
    profile.account_status === "suspended"
  ) {
    redirect("/account-suspended");
  }

  // Platform administrators always go to the admin dashboard.
  const adminEmails = (
    process.env.PLATFORM_ADMIN_EMAILS ?? ""
  )
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  const userEmail = user.email?.trim().toLowerCase();

  if (userEmail && adminEmails.includes(userEmail)) {
    redirect("/admin");
  }

  // Students do not need administrator approval.
  if (profile.role === "student") {
    redirect("/student/dashboard");
  }

  // Approved organization accounts can access their dashboards.
  if (
    profile.role === "college" &&
    profile.account_status === "approved"
  ) {
    redirect("/college/dashboard");
  }

  if (
    profile.role === "recruiter" &&
    profile.account_status === "approved"
  ) {
    redirect("/recruiter/dashboard");
  }

  // Pending or rejected organization applications.
  if (
    profile.role === "college" ||
    profile.role === "recruiter"
  ) {
    redirect("/organization-application");
  }

  redirect("/login");
}
