
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function PATCH(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();

    // 1. Authenticate the user.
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

    // 3. Confirm the user is an approved, active student.
    const { data: profile, error: profileError } = await supabase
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
        { error: "Approved, active student access is required." },
        { status: 403 }
      );
    }

    // 4. Validate the requested sharing setting.
    let body: { isAnalysisPublic?: unknown };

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
      typeof body.isAnalysisPublic !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Analysis visibility must be true or false." },
        { status: 400 }
      );
    }

    // 5. Before enabling sharing, verify institution membership.
    // Students can always turn sharing OFF, even after leaving.
    if (body.isAnalysisPublic === true) {
      const { data: membership, error: membershipError } =
        await supabase
          .from("institution_members")
          .select("id")
          .eq("student_id", user.id)
          .limit(1)
          .maybeSingle();

      if (membershipError) throw membershipError;

      if (!membership) {
        return NextResponse.json(
          {
            error:
              "Join an institution before sharing assessment summaries.",
          },
          { status: 403 }
        );
      }
    }

    // 6. Update only the student's own sharing preference.
    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        is_analysis_public: body.isAnalysisPublic,
      })
      .eq("id", user.id);

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      isAnalysisPublic: body.isAnalysisPublic,
    });
  } catch (error) {
    console.error("Analysis visibility update failed:", error);

    return NextResponse.json(
      { error: "Could not update analysis sharing settings." },
      { status: 500 }
    );
  }
}
