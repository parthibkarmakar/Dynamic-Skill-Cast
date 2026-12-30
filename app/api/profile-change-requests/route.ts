
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function isValidHttpUrl(value: string) {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const session = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await session.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to continue." },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 }
      );
    }

    const admin = createSupabaseAdminClient();

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      !["college", "recruiter"].includes(profile.role) ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        {
          error:
            "Only approved and active College/TPO or Recruiter accounts can request profile changes.",
        },
        { status: 403 }
      );
    }

    let body: any;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid profile update request." },
        { status: 400 }
      );
    }

    const proposedData = {
      full_name: cleanText(body.fullName, 100),
      headline: cleanText(body.headline, 160),
      organization_name: cleanText(body.organizationName, 180),
      website_url: cleanText(body.websiteUrl, 500),
      linkedin_company_url: cleanText(
        body.linkedinCompanyUrl,
        500
      ),
      applicant_linkedin_url: cleanText(
        body.applicantLinkedinUrl,
        500
      ),
      designation: cleanText(body.designation, 120),
      location: cleanText(body.location, 160),
    };

    if (
      !proposedData.full_name ||
      !proposedData.organization_name ||
      !proposedData.website_url ||
      !proposedData.designation ||
      !proposedData.location
    ) {
      return NextResponse.json(
        {
          error:
            "Please complete your name, organization, website, designation and location.",
        },
        { status: 400 }
      );
    }

    if (
      !isValidHttpUrl(proposedData.website_url) ||
      !isValidHttpUrl(proposedData.linkedin_company_url) ||
      !isValidHttpUrl(proposedData.applicant_linkedin_url)
    ) {
      return NextResponse.json(
        {
          error:
            "Please enter valid website and LinkedIn URLs beginning with http:// or https://.",
        },
        { status: 400 }
      );
    }

    if (
      profile.role === "recruiter" &&
      !proposedData.linkedin_company_url
    ) {
      return NextResponse.json(
        {
          error:
            "Company LinkedIn URL is required for Recruiter accounts.",
        },
        { status: 400 }
      );
    }

    // Existing application is optional for legacy approved accounts.
    const { data: application, error: applicationError } =
      await admin
        .from("organization_applications")
        .select("id, role, application_status")
        .eq("user_id", user.id)
        .maybeSingle();

    if (applicationError) throw applicationError;

    // If a record exists, it must belong to the same approved role.
    if (
      application &&
      (
        application.role !== profile.role ||
        application.application_status !== "approved"
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Your existing organization application is not approved. Please contact the administrator.",
        },
        { status: 403 }
      );
    }

    // Only one pending request per account.
    const { data: pendingRequest, error: pendingError } =
      await admin
        .from("profile_change_requests")
        .select("id")
        .eq("user_id", user.id)
        .eq("status", "pending")
        .limit(1)
        .maybeSingle();

    if (pendingError) throw pendingError;

    if (pendingRequest) {
      return NextResponse.json(
        {
          error:
            "You already have a profile-change request awaiting administrator review.",
        },
        { status: 409 }
      );
    }

    const { data: savedRequest, error: insertError } = await admin
      .from("profile_change_requests")
      .insert({
        user_id: user.id,
        role: profile.role,
        proposed_data: proposedData,
        status: "pending",
      })
      .select("id, status, created_at")
      .single();

    if (insertError) throw insertError;

    return NextResponse.json({
      success: true,
      message:
        "Your organization profile details have been submitted for administrator approval.",
      request: savedRequest,
    });
  } catch (error) {
    console.error("Profile-change request submission failed:", error);

    return NextResponse.json(
      {
        error:
          "Could not submit your profile-change request. Please try again.",
      },
      { status: 500 }
    );
  }
}
