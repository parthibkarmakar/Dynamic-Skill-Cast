
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";
import { logAdminAuditEvent } from "@/lib/admin-audit";

export const dynamic = "force-dynamic";

type Decision = "approved" | "rejected" | "resubmission_required";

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
        { status: 401 }
      ),
    };
  }

  if (!user.email_confirmed_at) {
    return {
      response: NextResponse.json(
        { error: "Administrator email verification is required." },
        { status: 403 }
      ),
    };
  }

  const allowedEmails = (
    process.env.PLATFORM_ADMIN_EMAILS || ""
  )
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (!allowedEmails.includes(user.email.toLowerCase())) {
    return {
      response: NextResponse.json(
        { error: "Platform administrator access required." },
        { status: 403 }
      ),
    };
  }

  // Verify that the administrator's own account is not suspended.
  const admin = createSupabaseAdminClient();

  const { data: adminProfile, error: adminProfileError } = await admin
    .from("profiles")
    .select("id, is_suspended, account_status")
    .eq("id", user.id)
    .maybeSingle();

  if (adminProfileError || !adminProfile) {
    console.error(
      "Administrator profile verification failed:",
      adminProfileError
    );

    return {
      response: NextResponse.json(
        { error: "Administrator profile could not be verified." },
        { status: 403 }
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
        { status: 403 }
      ),
    };
  }

  return { user };
}

function getWebsiteDomain(value: string | null | undefined) {
  if (!value) return "";

  try {
    const normalized = /^https?:\/\//i.test(value)
      ? value
      : `https://${value}`;

    return new URL(normalized)
      .hostname.toLowerCase()
      .replace(/^www\./, "");
  } catch {
    return "";
  }
}

function getEmailDomain(value: string | null | undefined) {
  if (!value || !value.includes("@")) return "";

  return value.split("@").pop()?.trim().toLowerCase() || "";
}

export async function GET() {
  try {
    const auth = await requireAdmin();

    if ("response" in auth) return auth.response;

    const admin = createSupabaseAdminClient();

    const { data: profiles, error: profilesError } = await admin
      .from("profiles")
      .select(
        "id, full_name, role, account_status, is_suspended, created_at"
      )
      .in("role", ["college", "recruiter"])
      .in("account_status", ["pending", "rejected"])
      .eq("is_suspended", false)
      .order("created_at", { ascending: true });

    if (profilesError) throw profilesError;

    const profileList = profiles || [];
    const userIds = profileList.map((profile) => profile.id);

    const [
      { data: contacts, error: contactsError },
      { data: applications, error: applicationsError },
    ] = userIds.length
      ? await Promise.all([
          admin
            .from("profile_contacts")
            .select("user_id, email")
            .in("user_id", userIds),

          admin
            .from("organization_applications")
            .select(
              "id, user_id, role, organization_name, website_url, linkedin_company_url, applicant_linkedin_url, designation, location, application_status, rejection_reason, admin_notes, reviewed_at, created_at"
            )
            .in("user_id", userIds),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];

    if (contactsError) throw contactsError;
    if (applicationsError) throw applicationsError;

    const emailByUserId = new Map(
      (contacts || []).map((contact) => [
        contact.user_id,
        contact.email || "",
      ])
    );

    const applicationByUserId = new Map(
      (applications || []).map((application) => [
        application.user_id,
        application,
      ])
    );

    const items = await Promise.all(
      profileList.map(async (profile) => {
        const email = emailByUserId.get(profile.id) || "";
        const application =
          applicationByUserId.get(profile.id) || null;

        const {
          data: { user: authUser },
          error: authError,
        } = await admin.auth.admin.getUserById(profile.id);

        if (authError) {
          console.error(
            "Could not check applicant email verification:",
            profile.id,
            authError.message
          );
        }

        const emailVerified = Boolean(
          authUser?.email_confirmed_at
        );

        const emailDomain = getEmailDomain(email);
        const websiteDomain = getWebsiteDomain(
          application?.website_url
        );

        // A mismatch is a manual-review warning only.
        const domainMismatch =
          Boolean(emailDomain && websiteDomain) &&
          emailDomain !== websiteDomain;

        return {
          ...profile,
          email,
          emailVerified,
          application,
          emailDomain,
          websiteDomain,
          domainMismatch,
        };
      })
    );

    return NextResponse.json({
      success: true,
      applications: items,
    });
  } catch (error) {
    console.error("Admin approvals GET error:", error);

    return NextResponse.json(
      { error: "Could not load organization applications." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();

    if ("response" in auth) return auth.response;

    const body = await request.json();

    const userId = String(body.userId || "").trim();
    const decision = body.decision as Decision;
    const reason = String(body.reason || "").trim();

    if (
      !userId ||
      !["approved", "rejected", "resubmission_required"].includes(
        decision
      )
    ) {
      return NextResponse.json(
        { error: "Invalid application decision." },
        { status: 400 }
      );
    }

    if (decision !== "approved" && !reason) {
      return NextResponse.json(
        { error: "Please provide a reason for this decision." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role, account_status, is_suspended")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile || !["college", "recruiter"].includes(profile.role)) {
      return NextResponse.json(
        {
          error:
            "Only College / TPO and Recruiter applications can be reviewed here.",
        },
        { status: 400 }
      );
    }

    if (
      profile.is_suspended ||
      profile.account_status === "suspended"
    ) {
      return NextResponse.json(
        { error: "Suspended accounts cannot be reviewed here." },
        { status: 403 }
      );
    }

    // Only pending or rejected accounts can be reviewed.
    if (!["pending", "rejected"].includes(profile.account_status)) {
      return NextResponse.json(
        {
          error:
            "This account is not in the pending or rejected review queue. Refresh the queue before continuing.",
        },
        { status: 409 }
      );
    }

    const {
      data: { user: applicant },
      error: applicantError,
    } = await admin.auth.admin.getUserById(userId);

    if (applicantError || !applicant) {
      return NextResponse.json(
        { error: "Could not verify the applicant account." },
        { status: 404 }
      );
    }

    if (decision === "approved" && !applicant.email_confirmed_at) {
      return NextResponse.json(
        {
          error:
            "The applicant must verify their email before approval.",
        },
        { status: 400 }
      );
    }

    const {
      data: application,
      error: applicationError,
    } = await admin
      .from("organization_applications")
      .select(
        "id, role, organization_name, website_url, linkedin_company_url, designation, location, application_status, rejection_reason, reviewed_by, reviewed_at, updated_at"
      )
      .eq("user_id", userId)
      .maybeSingle();

    if (applicationError) throw applicationError;

    if (!application) {
      return NextResponse.json(
        {
          error:
            "Organization application details are missing. Ask the applicant to submit their details before making a decision.",
        },
        { status: 400 }
      );
    }

    if (application.role !== profile.role) {
      return NextResponse.json(
        {
          error:
            "The application role does not match the account role. Please investigate this record before reviewing it.",
        },
        { status: 409 }
      );
    }

    if (decision === "approved") {
      const requiredDetails = [
        application.organization_name,
        application.website_url,
        application.designation,
        application.location,
      ];

      if (
        requiredDetails.some(
          (value) => !String(value || "").trim()
        )
      ) {
        return NextResponse.json(
          { error: "Some required organization details are missing." },
          { status: 400 }
        );
      }

      try {
        const website = new URL(application.website_url);

        if (!["http:", "https:"].includes(website.protocol)) {
          throw new Error("Invalid website protocol");
        }
      } catch {
        return NextResponse.json(
          { error: "The organization website URL is invalid." },
          { status: 400 }
        );
      }

      if (
        profile.role === "recruiter" &&
        !String(application.linkedin_company_url || "").trim()
      ) {
        return NextResponse.json(
          {
            error:
              "A company LinkedIn URL is required for recruiter approval.",
          },
          { status: 400 }
        );
      }
    }

    const now = new Date().toISOString();

    const applicationStatus =
      decision === "approved"
        ? "approved"
        : decision === "rejected"
          ? "rejected"
          : "resubmission_required";

    const profileStatus =
      decision === "approved"
        ? "approved"
        : decision === "rejected"
          ? "rejected"
          : "pending";

    // Update the application record first.
    const { error: updateApplicationError } = await admin
      .from("organization_applications")
      .update({
        application_status: applicationStatus,
        rejection_reason:
          decision === "approved" ? null : reason,
        reviewed_by: auth.user.id,
        reviewed_at: now,
        updated_at: now,
      })
      .eq("id", application.id);

    if (updateApplicationError) {
      throw updateApplicationError;
    }

    // Update only if the account is still eligible for review.
    const {
      data: updatedProfile,
      error: updateProfileError,
    } = await admin
      .from("profiles")
      .update({
        account_status: profileStatus,
        approved_at: decision === "approved" ? now : null,
      })
      .eq("id", userId)
      .eq("is_suspended", false)
      .in("account_status", ["pending", "rejected"])
      .in("role", ["college", "recruiter"])
      .select("id")
      .maybeSingle();

    if (updateProfileError || !updatedProfile) {
      // Restore the previous application review state.
      const { error: rollbackError } = await admin
        .from("organization_applications")
        .update({
          application_status: application.application_status,
          rejection_reason: application.rejection_reason,
          reviewed_by: application.reviewed_by,
          reviewed_at: application.reviewed_at,
          updated_at: application.updated_at,
        })
        .eq("id", application.id);

      if (rollbackError) {
        console.error(
          "Application rollback error:",
          rollbackError
        );
      }

      if (updateProfileError) throw updateProfileError;

      return NextResponse.json(
        {
          error:
            "The account changed while this decision was being processed. Refresh the review queue and try again.",
        },
        { status: 409 }
      );
    }

    // Record the administrator's decision in the audit log.
    await logAdminAuditEvent({
      adminId: auth.user.id,
      action: `organization.${decision}`,
      targetType: "organization_application",
      targetId: application.id,
      details: {
        userId,
        role: profile.role,
        organizationName: application.organization_name,
        decision,
        reason: decision === "approved" ? null : reason,
      },
    });

    return NextResponse.json({
      success: true,
      message:
        decision === "approved"
          ? "Organization account approved."
          : decision === "rejected"
            ? "Application rejected."
            : "Applicant asked to resubmit their details.",
    });
  } catch (error) {
    console.error("Admin approvals POST error:", error);

    return NextResponse.json(
      { error: "Could not process the application decision." },
      { status: 500 }
    );
  }
}
