
import { redirect } from "next/navigation";
import OrganizationApplicationForm from "@/components/OrganizationApplicationForm";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function OrganizationApplicationPage() {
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

  if (profile.role === "student") {
    redirect("/student/dashboard");
  }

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

  if (
    profile.role !== "college" &&
    profile.role !== "recruiter"
  ) {
    redirect("/login");
  }

  const admin = createSupabaseAdminClient();

  const { data: application, error } = await admin
    .from("organization_applications")
    .select(
      "id, organization_name, website_url, linkedin_company_url, applicant_linkedin_url, designation, location, application_status, rejection_reason, admin_notes, reviewed_at"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Organization application page error:", error);
    throw new Error("Unable to load organization application details.");
  }

  return (
    <OrganizationApplicationForm
      role={profile.role}
      initialApplication={application}
    />
  );
}
