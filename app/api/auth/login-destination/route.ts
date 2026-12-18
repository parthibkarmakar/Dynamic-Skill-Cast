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

    if (!profile) {
      return NextResponse.json(
        {
          success: false,
          error: "Your account profile could not be found.",
        },
        { status: 404 }
      );
    }

    // Suspended accounts
    if (profile.is_suspended) {
      return NextResponse.json({
        success: true,
        destination: "/account-suspended",
      });
    }

    // Pending or unapproved accounts
    if (profile.account_status !== "approved") {
      return NextResponse.json({
        success: true,
        destination: "/pending",
      });
    }

    // Role-based dashboard routing
    const destinations: Record<string, string> = {
      admin: "/admin",
      recruiter: "/recruiter/dashboard",
      college: "/college/dashboard",
      student: "/student/dashboard",
    };

    const destination = destinations[profile.role];

    if (!destination) {
      return NextResponse.json(
        {
          success: false,
          error: "Your account role is not recognized.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      destination,
    });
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