
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();

    const { user, profile } = await getCurrentProfile(supabase);

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "You are not authenticated. Please sign in again.",
        },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        {
          success: false,
          error: "Please verify your email before accessing DSC.",
        },
        { status: 403 }
      );
    }

    if (!profile) {
      return NextResponse.json(
        {
          success: false,
          error: "Your account profile could not be found.",
        },
        { status: 404 }
      );
    }

    // Suspended accounts cannot access any dashboard.
    if (
      profile.is_suspended ||
      profile.account_status === "suspended"
    ) {
      return NextResponse.json({
        success: true,
        destination: "/account-suspended",
      });
    }

    // Platform administrator access takes priority over normal roles.
    const allowedEmails = (
      process.env.PLATFORM_ADMIN_EMAILS || ""
    )
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (
      user.email &&
      allowedEmails.includes(user.email.trim().toLowerCase())
    ) {
      return NextResponse.json({
        success: true,
        destination: "/admin",
      });
    }

    // Students only require verified email.
    if (profile.role === "student") {
      return NextResponse.json({
        success: true,
        destination: "/student/dashboard",
      });
    }

    // College / TPO accounts require administrator approval.
    if (profile.role === "college") {
      return NextResponse.json({
        success: true,
        destination:
          profile.account_status === "approved"
            ? "/college/dashboard"
            : "/organization-application",
      });
    }

    // Recruiter accounts require administrator approval.
    if (profile.role === "recruiter") {
      return NextResponse.json({
        success: true,
        destination:
          profile.account_status === "approved"
            ? "/recruiter/dashboard"
            : "/organization-application",
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Your account role is not recognized.",
      },
      { status: 403 }
    );
  } catch (error) {
    console.error("Login destination error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to determine your login destination.",
      },
      { status: 500 }
    );
  }
}
