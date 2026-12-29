
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request) {
  try {
    // 1. Authenticate TPO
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

    // 2. Verify approved College / TPO account
    const { data: profile, error: profileError } =
      await session
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "college" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved College / TPO access is required." },
        { status: 403 }
      );
    }

    // 3. Validate request
    let body: {
      studentId?: unknown;
      shortlisted?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const studentId =
      typeof body.studentId === "string"
        ? body.studentId.trim()
        : "";

    const shortlisted = body.shortlisted;

    if (!uuidPattern.test(studentId)) {
      return NextResponse.json(
        { error: "Invalid student account." },
        { status: 400 }
      );
    }

    if (typeof shortlisted !== "boolean") {
      return NextResponse.json(
        { error: "Shortlist status must be true or false." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Find institution owned by this TPO
    const { data: institution, error: institutionError } =
      await admin
        .from("institutions")
        .select("id,name")
        .eq("owner_id", user.id)
        .maybeSingle();

    if (institutionError) throw institutionError;

    if (!institution) {
      return NextResponse.json(
        { error: "Create your institution workspace first." },
        { status: 404 }
      );
    }

    // 5. Verify student eligibility
    const { data: student, error: studentError } =
      await admin
        .from("profiles")
        .select("id")
        .eq("id", studentId)
        .eq("role", "student")
        .eq("account_status", "approved")
        .eq("is_suspended", false)
        .maybeSingle();

    if (studentError) throw studentError;

    if (!student) {
      return NextResponse.json(
        { error: "This student account is not available." },
        { status: 404 }
      );
    }

    // 6. Confirm membership in this TPO's institution
    const { data: membership, error: membershipError } =
      await admin
        .from("institution_members")
        .select("id")
        .eq("institution_id", institution.id)
        .eq("student_id", studentId)
        .maybeSingle();

    if (membershipError) throw membershipError;

    if (!membership) {
      return NextResponse.json(
        {
          error:
            "This student is not a member of your institution.",
        },
        { status: 404 }
      );
    }

    // 7. Update institution shortlist status
    const { error: updateError } = await admin
      .from("institution_members")
      .update({
        is_shortlisted: shortlisted,
        shortlisted_at: shortlisted
          ? new Date().toISOString()
          : null,
        shortlisted_by: shortlisted ? user.id : null,
      })
      .eq("institution_id", institution.id)
      .eq("student_id", studentId);

    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      shortlisted,
      institutionName: institution.name,
      message: shortlisted
        ? "Student added to your institution shortlist."
        : "Student removed from your institution shortlist.",
    });
  } catch (error) {
    console.error("Institution shortlist update failed:", error);

    return NextResponse.json(
      {
        error:
          "Could not update institution shortlist. Please try again.",
      },
      { status: 500 }
    );
  }
}
