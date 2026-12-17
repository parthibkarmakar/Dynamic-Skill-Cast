
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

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
        { status: 401 },
      );
    }

    const allowedEmails = (process.env.PLATFORM_ADMIN_EMAILS || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedEmails.includes(user.email.toLowerCase())) {
      return NextResponse.json(
        { error: "Platform administrator access required." },
        { status: 403 },
      );
    }

    // 2. Validate the request
    const body = await request.json();
    const userId = String(body.userId || "");
    const suspended = body.suspended;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ||
      typeof suspended !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid user ID or suspension status." },
        { status: 400 },
      );
    }

    // 3. Prevent self-suspension
    if (userId === user.id) {
      return NextResponse.json(
        { error: "You cannot suspend or reactivate your own account." },
        { status: 403 },
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Verify the target account
    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .maybeSingle();

    if (targetError) throw targetError;

    if (!target || !["student", "recruiter", "college"].includes(target.role)) {
      return NextResponse.json(
        { error: "Target account not found." },
        { status: 404 },
      );
    }

    // 5. Protect all platform administrator accounts
    const { data: targetAuth, error: authError } =
      await admin.auth.admin.getUserById(userId);

    if (authError) throw authError;

    const targetEmail = targetAuth.user?.email?.toLowerCase();

    if (targetEmail && allowedEmails.includes(targetEmail)) {
      return NextResponse.json(
        { error: "Platform administrator accounts cannot be suspended here." },
        { status: 403 },
      );
    }

    // 6. Update only the suspension field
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
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      userId: updated.id,
      is_suspended: updated.is_suspended,
    });
  } catch (error) {
    console.error("Admin suspension API error:", error);

    return NextResponse.json(
      { error: "Could not update account suspension status." },
      { status: 500 },
    );
  }
}
