
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function POST() {
  try {
    // 1. Authenticate student.
    const session = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await session.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 }
      );
    }

    // 2. Verify student account.
    const { data: profile, error: profileError } =
      await session
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "student" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved student access is required." },
        { status: 403 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 3. Check existing institution membership.
    const {
      data: membership,
      error: membershipError,
    } = await admin
      .from("institution_members")
      .select("id,institution_id")
      .eq("student_id", user.id)
      .maybeSingle();

    if (membershipError) throw membershipError;

    if (!membership) {
      return NextResponse.json(
        {
          error:
            "You are not currently a member of an institution.",
        },
        { status: 404 }
      );
    }

    // 4. Disable institution assessment sharing first.
    // This ensures an old sharing preference cannot be
    // carried into a future institution membership.
    const { error: visibilityError } = await admin
      .from("profiles")
      .update({
        is_analysis_public: false,
      })
      .eq("id", user.id);

    if (visibilityError) {
      throw visibilityError;
    }

    // 5. Remove institution membership.
    const { error: deleteError } = await admin
      .from("institution_members")
      .delete()
      .eq("student_id", user.id)
      .eq("institution_id", membership.institution_id);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({
      success: true,
      message:
        "You have successfully left your institution. Institution assessment sharing has been disabled.",
    });
  } catch (error) {
    console.error("Institution leave failed:", error);

    return NextResponse.json(
      {
        error:
          "Could not leave institution. Please try again.",
      },
      { status: 500 }
    );
  }
}
