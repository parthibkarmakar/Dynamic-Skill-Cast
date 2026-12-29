
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

async function getApplicant() {
  const session = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await session.auth.getUser();

  if (authError || !user) {
    return {
      error: NextResponse.json(
        { error: "Please sign in to continue." },
        { status: 401 }
      ),
    };
  }

  if (!user.email_confirmed_at) {
    return {
      error: NextResponse.json(
        { error: "Please verify your email before accessing this page." },
        { status: 403 }
      ),
    };
  }

  const { data: profile, error: profileError } = await session
    .from("profiles")
    .select("id, role, account_status, is_suspended")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return {
      error: NextResponse.json(
        { error: "Your DSC account profile could not be found." },
        { status: 404 }
      ),
    };
  }

  if (!["college", "recruiter"].includes(profile.role)) {
    return {
      error: NextResponse.json(
        {
          error:
            "This page is only available to College / TPO and Recruiter accounts.",
        },
        { status: 403 }
      ),
    };
  }

  if (
    profile.is_suspended ||
    profile.account_status === "suspended"
  ) {
    return {
      error: NextResponse.json(
        { error: "Your account is suspended." },
        { status: 403 }
      ),
    };
  }

  return { user, profile };
}

function validHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const applicant = await getApplicant();

    if ("error" in applicant) return applicant.error;

    const admin = createSupabaseAdminClient();

    const { data: application, error } = await admin
      .from("organization_applications")
      .select(
        "id, user_id, role, organization_name, website_url, linkedin_company_url, applicant_linkedin_url, designation, location, application_status, rejection_reason, admin_notes, reviewed_at, created_at, updated_at"
      )
      .eq("user_id", applicant.user.id)
      .maybeSingle();

    if (error) throw error;

    return NextResponse.json({
      success: true,
      application: application || null,
      accountStatus: applicant.profile.account_status,
      role: applicant.profile.role,
    });
  } catch (error) {
    console.error("Organization application GET error:", error);

    return NextResponse.json(
      { error: "Could not load your organization application." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const applicant = await getApplicant();

    if ("error" in applicant) return applicant.error;

    if (applicant.profile.account_status === "approved") {
      return NextResponse.json(
        {
          error:
            "Your organization account is already approved. Application editing is unavailable.",
        },
        { status: 403 }
      );
    }

    let body: any;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid application request." },
        { status: 400 }
      );
    }

    const organizationName = String(
      body.organization_name || ""
    ).trim();

    const websiteUrl = String(body.website_url || "").trim();

    const companyLinkedinUrl = String(
      body.linkedin_company_url || ""
    ).trim();

    const applicantLinkedinUrl = String(
      body.applicant_linkedin_url || ""
    ).trim();

    const designation = String(body.designation || "").trim();
    const location = String(body.location || "").trim();

    if (
      !organizationName ||
      !websiteUrl ||
      !designation ||
      !location
    ) {
      return NextResponse.json(
        { error: "Please complete all required organization details." },
        { status: 400 }
      );
    }

    if (!validHttpUrl(websiteUrl)) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid organization website URL beginning with http:// or https://.",
        },
        { status: 400 }
      );
    }

    if (
      companyLinkedinUrl &&
      !validHttpUrl(companyLinkedinUrl)
    ) {
      return NextResponse.json(
        { error: "Please enter a valid organization LinkedIn URL." },
        { status: 400 }
      );
    }

    if (
      applicantLinkedinUrl &&
      !validHttpUrl(applicantLinkedinUrl)
    ) {
      return NextResponse.json(
        { error: "Please enter a valid personal LinkedIn URL." },
        { status: 400 }
      );
    }

    if (
      applicant.profile.role === "recruiter" &&
      !companyLinkedinUrl
    ) {
      return NextResponse.json(
        {
          error:
            "Company LinkedIn URL is required for recruiter accounts.",
        },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // Preserve the complete previous application for rollback.
    const { data: previousApplication, error: previousError } =
      await admin
        .from("organization_applications")
        .select(
          "id, user_id, role, organization_name, website_url, linkedin_company_url, applicant_linkedin_url, designation, location, application_status, rejection_reason, admin_notes, reviewed_by, reviewed_at, created_at, updated_at"
        )
        .eq("user_id", applicant.user.id)
        .maybeSingle();

    if (previousError) throw previousError;

    const now = new Date().toISOString();

    const { data: application, error: applicationError } = await admin
      .from("organization_applications")
      .upsert(
        {
          user_id: applicant.user.id,
          role: applicant.profile.role,
          organization_name: organizationName,
          website_url: websiteUrl,
          linkedin_company_url: companyLinkedinUrl || null,
          applicant_linkedin_url: applicantLinkedinUrl || null,
          designation,
          location,
          application_status: "pending",
          rejection_reason: null,
          reviewed_by: null,
          reviewed_at: null,
          updated_at: now,
        },
        { onConflict: "user_id" }
      )
      .select(
        "id, user_id, role, organization_name, website_url, linkedin_company_url, applicant_linkedin_url, designation, location, application_status, rejection_reason, admin_notes, reviewed_at, created_at, updated_at"
      )
      .single();

    if (applicationError) throw applicationError;

    // Only update a profile that is still eligible for submission.
    const {
      data: updatedProfile,
      error: profileError,
    } = await admin
      .from("profiles")
      .update({
        account_status: "pending",
        approved_at: null,
      })
      .eq("id", applicant.user.id)
      .eq("role", applicant.profile.role)
      .eq("is_suspended", false)
      .in("account_status", ["pending", "rejected"])
      .select("id")
      .maybeSingle();

    if (profileError || !updatedProfile) {
      console.error(
        "Organization profile update failed:",
        profileError
      );

      // Restore the complete previous application.
      if (previousApplication) {
        const { error: rollbackError } = await admin
          .from("organization_applications")
          .update({
            role: previousApplication.role,
            organization_name: previousApplication.organization_name,
            website_url: previousApplication.website_url,
            linkedin_company_url:
              previousApplication.linkedin_company_url,
            applicant_linkedin_url:
              previousApplication.applicant_linkedin_url,
            designation: previousApplication.designation,
            location: previousApplication.location,
            application_status:
              previousApplication.application_status,
            rejection_reason: previousApplication.rejection_reason,
            admin_notes: previousApplication.admin_notes,
            reviewed_by: previousApplication.reviewed_by,
            reviewed_at: previousApplication.reviewed_at,
            updated_at: previousApplication.updated_at,
          })
          .eq("id", previousApplication.id);

        if (rollbackError) {
          console.error(
            "Organization application rollback error:",
            rollbackError
          );
        }
      } else {
        const { error: rollbackError } = await admin
          .from("organization_applications")
          .delete()
          .eq("user_id", applicant.user.id);

        if (rollbackError) {
          console.error(
            "Organization application rollback error:",
            rollbackError
          );
        }
      }

      if (profileError) throw profileError;

      return NextResponse.json(
        {
          error:
            "Your account changed while the application was being submitted. Refresh the page and try again.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "Your organization details have been submitted for administrator review.",
      application,
    });
  } catch (error) {
    console.error("Organization application PUT error:", error);

    return NextResponse.json(
      { error: "Could not submit your organization application." },
      { status: 500 }
    );
  }
}
