
import { redirect } from "next/navigation";
import DashboardFrame from "@/components/DashboardFrame";
import OrganizationProfileEditor from "@/components/OrganizationProfileEditor";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function OrganizationProfilePage() {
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

  if (!["college", "recruiter"].includes(profile.role)) {
    redirect("/student/profile");
  }

  // Account approval remains mandatory.
  if (profile.account_status !== "approved") {
    redirect("/organization-application");
  }

  const admin = createSupabaseAdminClient();

  // Existing application is optional for legacy approved accounts.
  const { data: application, error: applicationError } =
    await admin
      .from("organization_applications")
      .select(
        "organization_name, website_url, linkedin_company_url, applicant_linkedin_url, designation, location, application_status, role"
      )
      .eq("user_id", user.id)
      .maybeSingle();

  if (applicationError) throw applicationError;

  // If an application exists, it must match the approved account.
  if (
    application &&
    (
      application.role !== profile.role ||
      application.application_status !== "approved"
    )
  ) {
    redirect("/organization-application");
  }

  let organizationName = application?.organization_name || "";

  // Load the existing institution for College accounts.
  if (profile.role === "college") {
    const { data: institution, error: institutionError } =
      await admin
        .from("institutions")
        .select("name")
        .eq("owner_id", user.id)
        .maybeSingle();

    if (institutionError) throw institutionError;

    if (institution?.name) {
      organizationName = institution.name;
    }
  }

  const initialData = {
    fullName: profile.full_name || "",
    headline: profile.headline || "",
    organizationName,
    websiteUrl: application?.website_url || "",
    linkedinCompanyUrl:
      application?.linkedin_company_url || "",
    applicantLinkedinUrl:
      application?.applicant_linkedin_url || "",
    designation: application?.designation || "",
    location: application?.location || "",
  };

  return (
    <DashboardFrame
      role={profile.role}
      name={profile.full_name || user.email || "User"}
      email={user.email}
    >
      <div className="workspace-content">
        <div className="page-heading">
          <div>
            <span className="eyebrow">
              ACCOUNT SETTINGS
            </span>

            <h1>Organization profile</h1>

            <p>
              Manage your approved organization and contact
              information.
            </p>
          </div>

          <span className="status-pill">
            <i /> Approved account
          </span>
        </div>

        <OrganizationProfileEditor
          initialData={initialData}
          role={profile.role}
        />
      </div>
    </DashboardFrame>
  );
}
