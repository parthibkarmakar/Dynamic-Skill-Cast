
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function PATCH(request: Request) {
  try {
    // 1. Authenticate the user.
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    // 2. Require verified email.
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 }
      );
    }

    // 3. Verify the student profile and account status.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      throw profileError;
    }

    if (
      !profile ||
      profile.role !== "student" ||
      profile.account_status !== "approved" ||
      profile.is_suspended ||
      profile.account_status === "suspended"
    ) {
      return NextResponse.json(
        { error: "Approved, active student access is required." },
        { status: 403 }
      );
    }

    // 4. Validate the requested visibility setting.
    let body: { isProfilePublic?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      typeof body.isProfilePublic !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Visibility must be true or false." },
        { status: 400 }
      );
    }

    // 5. Update only the authenticated student's own profile.
    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        is_profile_public: body.isProfilePublic,
      })
      .eq("id", user.id);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({
      success: true,
      isProfilePublic: body.isProfilePublic,
    });
  } catch (error) {
    console.error("Profile visibility update failed:", error);

    return NextResponse.json(
      { error: "Could not update profile visibility." },
      { status: 500 }
    );
  }
}
