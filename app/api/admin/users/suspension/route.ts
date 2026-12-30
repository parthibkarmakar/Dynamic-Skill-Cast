
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { logAdminAuditEvent } from "@/lib/admin-audit";

export async function PATCH(request: Request) {
  try {
    // 1. Verify the logged-in administrator
    const session = await createSupabaseServerClient();

    const {
      data: { user },
    } = await session.auth.getUser();

    if (!user?.email) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    // Require verified administrator email
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Email verification required." },
        { status: 403 }
      );
    }

    // Verify platform administrator access
    const allowedEmails = (process.env.PLATFORM_ADMIN_EMAILS || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedEmails.includes(user.email.toLowerCase())) {
      return NextResponse.json(
        { error: "Platform administrator access required." },
        { status: 403 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 2. Verify administrator profile and account status
    const { data: adminProfile, error: adminProfileError } = await admin
      .from("profiles")
      .select("id, is_suspended, account_status")
      .eq("id", user.id)
      .maybeSingle();

    if (adminProfileError || !adminProfile) {
      return NextResponse.json(
        { error: "Administrator profile could not be verified." },
        { status: 403 }
      );
    }

    if (
      adminProfile.is_suspended ||
      adminProfile.account_status === "suspended"
    ) {
      return NextResponse.json(
        { error: "This administrator account is suspended." },
        { status: 403 }
      );
    }

    // 3. Validate the request
    let body: { userId?: unknown; suspended?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const userId =
      typeof body.userId === "string" ? body.userId : "";

    const suspended = body.suspended;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        userId
      ) ||
      typeof suspended !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid user ID or suspension status." },
        { status: 400 }
      );
    }

    // 4. Prevent self-suspension or self-reactivation
    if (userId === user.id) {
      return NextResponse.json(
        {
          error:
            "You cannot suspend or reactivate your own administrator account.",
        },
        { status: 403 }
      );
    }

    // 5. Verify the target account
    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id, role, is_suspended")
      .eq("id", userId)
      .maybeSingle();

    if (targetError) throw targetError;

    if (
      !target ||
      !["student", "recruiter", "college"].includes(target.role)
    ) {
      return NextResponse.json(
        { error: "Target account not found." },
        { status: 404 }
      );
    }

    // 6. Protect all platform administrator accounts
    const { data: targetAuth, error: authError } =
      await admin.auth.admin.getUserById(userId);

    if (authError) throw authError;

    const targetEmail = targetAuth.user?.email?.toLowerCase();

    if (targetEmail && allowedEmails.includes(targetEmail)) {
      return NextResponse.json(
        {
          error:
            "Platform administrator accounts cannot be suspended here.",
        },
        { status: 403 }
      );
    }

    // 7. Update only the suspension field
    const { data: updated, error: updateError } = await admin
      .from("profiles")
      .update({ is_suspended: suspended })
      .eq("id", userId)
      .select("id, is_suspended")
      .maybeSingle();

    if (updateError) throw updateError;

    if (!updated) {
      return NextResponse.json(
        { error: "Could not update the target account." },
        { status: 404 }
      );
    }

    // 8. Record the administrator's action
    await logAdminAuditEvent({
      adminId: user.id,
      action: suspended ? "user.suspended" : "user.reactivated",
      targetType: "profile",
      targetId: updated.id,
      details: {
        role: target.role,
        previousSuspensionStatus: target.is_suspended,
        newSuspensionStatus: updated.is_suspended,
      },
    });

    return NextResponse.json({
      success: true,
      userId: updated.id,
      is_suspended: updated.is_suspended,
    });
  } catch (error) {
    console.error("Admin suspension API error:", error);

    return NextResponse.json(
      { error: "Could not update account suspension status." },
      { status: 500 }
    );
  }
}
