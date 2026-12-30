import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";
import { logAdminAuditEvent } from "@/lib/admin-audit";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const session = await createSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await session.auth.getUser();

  if (error || !user?.email) {
    return {
      response: NextResponse.json(
        { error: "Please sign in to continue." },
        { status: 401 },
      ),
    };
  }

  if (!user.email_confirmed_at) {
    return {
      response: NextResponse.json(
        { error: "Administrator email verification is required." },
        { status: 403 },
      ),
    };
  }

  const allowedEmails = (process.env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (!allowedEmails.includes(user.email.toLowerCase())) {
    return {
      response: NextResponse.json(
        { error: "Platform administrator access required." },
        { status: 403 },
      ),
    };
  }

  const admin = createSupabaseAdminClient();

  const { data: adminProfile, error: adminProfileError } = await admin
    .from("profiles")
    .select("id, is_suspended, account_status")
    .eq("id", user.id)
    .maybeSingle();

  if (adminProfileError || !adminProfile) {
    return {
      response: NextResponse.json(
        { error: "Administrator profile could not be verified." },
        { status: 403 },
      ),
    };
  }

  if (
    adminProfile.is_suspended ||
    adminProfile.account_status === "suspended"
  ) {
    return {
      response: NextResponse.json(
        { error: "Suspended administrators cannot perform this action." },
        { status: 403 },
      ),
    };
  }

  return { user };
}

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validHttpUrl(value: string) {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const auth = await requireAdmin();

    if ("response" in auth) return auth.response;

    const admin = createSupabaseAdminClient();

    const { data: requests, error } = await admin
      .from("profile_change_requests")
      .select(
        "id, user_id, role, proposed_data, status, rejection_reason, reviewed_by, reviewed_at, created_at",
      )
      .order("created_at", { ascending: false });

    if (error) throw error;

    const userIds = [...new Set((requests || []).map((item) => item.user_id))];

    const [
      { data: profiles, error: profilesError },
      { data: applications, error: applicationsError },
    ] = userIds.length
      ? await Promise.all([
          admin
            .from("profiles")
            .select(
              "id, full_name, headline, role, account_status, is_suspended",
            )
            .in("id", userIds),

          admin
            .from("organization_applications")
            .select(
              "user_id, role, organization_name, website_url, linkedin_company_url, applicant_linkedin_url, designation, location, application_status",
            )
            .in("user_id", userIds),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];

    if (profilesError) throw profilesError;
    if (applicationsError) throw applicationsError;

    const profileMap = new Map((profiles || []).map((item) => [item.id, item]));

    const applicationMap = new Map(
      (applications || []).map((item) => [item.user_id, item]),
    );

    const result = (requests || []).map((item) => ({
      ...item,
      profile: profileMap.get(item.user_id) || null,
      currentApplication: applicationMap.get(item.user_id) || null,
    }));

    return NextResponse.json({
      success: true,
      requests: result,
    });
  } catch (error) {
    console.error("Admin profile-change GET error:", error);

    return NextResponse.json(
      { error: "Could not load profile-change requests." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();

    if ("response" in auth) return auth.response;

    let body: any;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid review request." },
        { status: 400 },
      );
    }

    const requestId = cleanText(body.requestId, 100);
    const decision = cleanText(body.decision, 20);
    const reason = cleanText(body.reason, 1000);

    if (!requestId || !["approved", "rejected"].includes(decision)) {
      return NextResponse.json(
        { error: "Invalid profile-change decision." },
        { status: 400 },
      );
    }

    if (decision === "rejected" && !reason) {
      return NextResponse.json(
        { error: "Please provide a rejection reason." },
        { status: 400 },
      );
    }

    const admin = createSupabaseAdminClient();

    const { data: changeRequest, error: requestError } = await admin
      .from("profile_change_requests")
      .select("id, user_id, role, proposed_data, status")
      .eq("id", requestId)
      .maybeSingle();

    if (requestError) throw requestError;

    if (!changeRequest) {
      return NextResponse.json(
        { error: "Profile-change request not found." },
        { status: 404 },
      );
    }

    if (changeRequest.status !== "pending") {
      return NextResponse.json(
        {
          error: "This request has already been reviewed. Refresh the page.",
        },
        { status: 409 },
      );
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role, account_status, is_suspended")
      .eq("id", changeRequest.user_id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== changeRequest.role ||
      !["college", "recruiter"].includes(profile.role) ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        {
          error: "The account is no longer eligible for profile changes.",
        },
        { status: 409 },
      );
    }

    const now = new Date().toISOString();

    if (decision === "approved") {
      const data = changeRequest.proposed_data as Record<string, unknown>;

      const proposed = {
        full_name: cleanText(data.full_name, 100),
        headline: cleanText(data.headline, 160),
        organization_name: cleanText(data.organization_name, 180),
        website_url: cleanText(data.website_url, 500),
        linkedin_company_url: cleanText(data.linkedin_company_url, 500),
        applicant_linkedin_url: cleanText(data.applicant_linkedin_url, 500),
        designation: cleanText(data.designation, 120),
        location: cleanText(data.location, 160),
      };

      if (
        !proposed.full_name ||
        !proposed.organization_name ||
        !proposed.website_url ||
        !proposed.designation ||
        !proposed.location ||
        !validHttpUrl(proposed.website_url) ||
        !validHttpUrl(proposed.linkedin_company_url) ||
        !validHttpUrl(proposed.applicant_linkedin_url) ||
        (profile.role === "recruiter" && !proposed.linkedin_company_url)
      ) {
        return NextResponse.json(
          {
            error:
              "The submitted profile details are invalid. The request cannot be approved.",
          },
          { status: 400 },
        );
      }

      // Check whether an organization application already exists.
      const { data: application, error: applicationError } = await admin
        .from("organization_applications")
        .select("id, role, application_status")
        .eq("user_id", profile.id)
        .maybeSingle();

      if (applicationError) throw applicationError;

      // Existing application records must belong to the same
      // role and already be approved.
      if (
        application &&
        (application.role !== profile.role ||
          application.application_status !== "approved")
      ) {
        return NextResponse.json(
          {
            error:
              "The existing organization application is not approved or does not match this account.",
          },
          { status: 409 },
        );
      }

      // Validate the College institution BEFORE changing anything.
      // Its ID and invite code must remain untouched.
      let institutionId: string | null = null;

      if (profile.role === "college") {
        const { data: institution, error: institutionError } = await admin
          .from("institutions")
          .select("id")
          .eq("owner_id", profile.id)
          .maybeSingle();

        if (institutionError) throw institutionError;

        if (!institution) {
          return NextResponse.json(
            {
              error:
                "The College institution record could not be found. No profile changes were applied.",
            },
            { status: 409 },
          );
        }

        institutionId = institution.id;
      }

      // Update the basic profile.
      const { error: updateProfileError } = await admin
        .from("profiles")
        .update({
          full_name: proposed.full_name,
          headline: proposed.headline || null,
        })
        .eq("id", profile.id)
        .eq("role", profile.role)
        .eq("account_status", "approved")
        .eq("is_suspended", false);

      if (updateProfileError) throw updateProfileError;

      const applicationValues = {
        user_id: profile.id,
        role: profile.role,
        organization_name: proposed.organization_name,
        website_url: proposed.website_url,
        linkedin_company_url: proposed.linkedin_company_url || null,
        applicant_linkedin_url: proposed.applicant_linkedin_url || null,
        designation: proposed.designation,
        location: proposed.location,
        application_status: "approved",
        updated_at: now,
      };

      if (application) {
        // Update an existing approved application.
        const { error: updateApplicationError } = await admin
          .from("organization_applications")
          .update({
            organization_name: applicationValues.organization_name,
            website_url: applicationValues.website_url,
            linkedin_company_url: applicationValues.linkedin_company_url,
            applicant_linkedin_url: applicationValues.applicant_linkedin_url,
            designation: applicationValues.designation,
            location: applicationValues.location,
            updated_at: now,
          })
          .eq("id", application.id)
          .eq("application_status", "approved");

        if (updateApplicationError) throw updateApplicationError;
      } else {
        // Legacy approved accounts have no application record.
        // Create one without restarting account verification.
        const { error: insertApplicationError } = await admin
          .from("organization_applications")
          .insert(applicationValues);

        if (insertApplicationError) {
          throw insertApplicationError;
        }
      }

      // Keep the College institution name synchronized.
      // Only the name is changed: ID and invite_code are preserved.
      if (profile.role === "college" && institutionId) {
        const { error: institutionUpdateError } = await admin
          .from("institutions")
          .update({
            name: proposed.organization_name,
          })
          .eq("id", institutionId)
          .eq("owner_id", profile.id);

        if (institutionUpdateError) {
          throw institutionUpdateError;
        }
      }
    }

    // Mark the request reviewed after applying the decision.
    const { data: reviewedRequest, error: reviewError } = await admin
      .from("profile_change_requests")
      .update({
        status: decision,
        rejection_reason: decision === "rejected" ? reason : null,
        reviewed_by: auth.user.id,
        reviewed_at: now,
        updated_at: now,
      })
      .eq("id", requestId)
      .eq("status", "pending")
      .select("id, status, reviewed_at")
      .maybeSingle();

    if (reviewError) throw reviewError;

    if (!reviewedRequest) {
      return NextResponse.json(
        {
          error:
            "The request status changed during review. Refresh the page and verify the current details.",
        },
        { status: 409 },
      );
    }

    // Record the administrator's profile-change decision.
    await logAdminAuditEvent({
      adminId: auth.user.id,
      action: `profile_change.${decision}`,
      targetType: "profile_change_request",
      targetId: changeRequest.id,
      details: {
        userId: changeRequest.user_id,
        role: changeRequest.role,
        decision,
        reason: decision === "rejected" ? reason : null,
      },
    });

    return NextResponse.json({
      success: true,
      message:
        decision === "approved"
          ? "Profile changes approved and applied."
          : "Profile-change request rejected.",
      request: reviewedRequest,
    });
  } catch (error) {
    console.error("Admin profile-change review error:", error);

    return NextResponse.json(
      {
        error:
          "Could not process the profile-change request. Please try again.",
      },
      { status: 500 },
    );
  }
}
