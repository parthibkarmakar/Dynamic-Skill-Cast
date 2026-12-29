import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user?.email) {
      return NextResponse.json(
        { authorized: false, message: "Please sign in first." },
        { status: 401 }
      );
    }

    // Require verified administrator email.
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        {
          authorized: false,
          message: "Administrator email verification is required.",
        },
        { status: 403 }
      );
    }

    // Verify the configured platform administrator allow-list.
    const allowedEmails = (process.env.PLATFORM_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedEmails.includes(user.email.toLowerCase())) {
      return NextResponse.json(
        {
          authorized: false,
          message: "You are not authorized as an administrator.",
        },
        { status: 403 }
      );
    }

    // An allow-listed email must not override account suspension.
    const admin = createSupabaseAdminClient();

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, is_suspended, account_status")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error(
        "Administrator access profile check failed:",
        profileError
      );

      return NextResponse.json(
        {
          authorized: false,
          message: "Administrator account could not be verified.",
        },
        { status: 403 }
      );
    }

    if (
      profile.is_suspended ||
      profile.account_status === "suspended"
    ) {
      return NextResponse.json(
        {
          authorized: false,
          message: "Suspended accounts cannot access administrator features.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ authorized: true });
  } catch (error) {
    console.error("Admin access check failed:", error);

    return NextResponse.json(
      {
        authorized: false,
        message: "Unable to verify administrator access.",
      },
      { status: 500 }
    );
  }
}