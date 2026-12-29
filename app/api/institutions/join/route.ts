
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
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

    // 2. Verify approved, active student account.
    const { data: profile, error: profileError } = await session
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

    // 3. Validate request body.
    let body: {
      consent?: unknown;
      inviteCode?: unknown;
      batchYear?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (body.consent !== true) {
      return NextResponse.json(
        {
          error:
            "Please confirm that you agree to share your basic profile information with the institution. Assessment sharing is optional and controlled separately.",
        },
        { status: 400 }
      );
    }

    const invite =
      typeof body.inviteCode === "string"
        ? body.inviteCode.trim().toUpperCase()
        : "";

    if (!/^[A-F0-9]{8}$/.test(invite)) {
      return NextResponse.json(
        { error: "Enter a valid 8-character invite code." },
        { status: 400 }
      );
    }

    const batchYear = Number(body.batchYear);
    const currentYear = new Date().getFullYear();

    if (
      !Number.isInteger(batchYear) ||
      batchYear < currentYear - 2 ||
      batchYear > currentYear + 8
    ) {
      return NextResponse.json(
        { error: "Enter a valid expected graduation year." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Find institution using invite code.
    const { data: institution, error: institutionError } = await admin
      .from("institutions")
      .select("id,name")
      .eq("invite_code", invite)
      .maybeSingle();

    if (institutionError) throw institutionError;

    if (!institution) {
      return NextResponse.json(
        { error: "That invite code was not found." },
        { status: 404 }
      );
    }

    // 5. Check whether student already belongs to an institution.
    const { data: existingMembership, error: membershipError } =
      await admin
        .from("institution_members")
        .select("id,institution_id")
        .eq("student_id", user.id)
        .maybeSingle();

    if (membershipError) throw membershipError;

    if (existingMembership) {
      if (existingMembership.institution_id === institution.id) {
        return NextResponse.json(
          { error: "You have already joined this institution." },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          error:
            "You already belong to another institution. Leave your current institution before joining a new one.",
        },
        { status: 409 }
      );
    }

    // 6. Reset assessment sharing before creating a new membership.
    // Joining an institution must never automatically expose assessments.
    const { error: visibilityError } = await admin
      .from("profiles")
      .update({ is_analysis_public: false })
      .eq("id", user.id);

    if (visibilityError) throw visibilityError;

    // 7. Create institution membership.
    const { error: insertError } = await admin
      .from("institution_members")
      .insert({
        institution_id: institution.id,
        student_id: user.id,
        batch_year: batchYear,
        consented_at: new Date().toISOString(),
      });

    if (insertError) throw insertError;

    return NextResponse.json({
      success: true,
      institutionName: institution.name,
      isAnalysisPublic: false,
    });
  } catch (error) {
    console.error("Institution join failed:", error);

    return NextResponse.json(
      { error: "Could not join institution. Please try again." },
      { status: 500 }
    );
  }
}
