
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    // Check platform administrator access on the server.
    const allowedEmails = (
      process.env.PLATFORM_ADMIN_EMAILS || ""
    )
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    const userEmail = user.email?.toLowerCase() || "";

    if (userEmail && allowedEmails.includes(userEmail)) {
      return NextResponse.json({
        success: true,
        destination: "/admin",
      });
    }

    // Fetch the normal user's profile.
    const { data: profile, error: profileError } =
      await supabase
        .from("profiles")
        .select("role, account_status, is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError || !profile) {
      return NextResponse.json(
        { error: "User profile not found." },
        { status: 404 }
      );
    }

    // Suspended accounts cannot access dashboards.
    if (profile.is_suspended) {
      return NextResponse.json({
        success: true,
        destination: "/account-suspended",
      });
    }

    // Pending and rejected accounts.
    if (profile.account_status !== "approved") {
      return NextResponse.json({
        success: true,
        destination: "/pending",
      });
    }

    // Normal role-based routing.
    const destinations: Record<string, string> = {
      student: "/student/dashboard",
      recruiter: "/recruiter/dashboard",
      college: "/college/dashboard",
    };

    const destination = destinations[profile.role];

    if (!destination) {
      return NextResponse.json(
        { error: "Invalid account role." },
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
      { error: "Unable to determine login destination." },
      { status: 500 }
    );
  }
}
