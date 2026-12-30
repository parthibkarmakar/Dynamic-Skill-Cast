
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function DELETE(request: Request) {
  try {
    // 1. Authenticate the college/TPO user.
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

    // 2. Verify approved and active college account.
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
        { error: "Approved College/TPO access is required." },
        { status: 403 }
      );
    }

    // 3. Validate student ID.
    let body: { studentId?: unknown };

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

    if (!uuidPattern.test(studentId)) {
      return NextResponse.json(
        { error: "Invalid student account." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Find the institution owned by this TPO.
    const { data: institution, error: institutionError } =
      await admin
        .from("institutions")
        .select("id,name")
        .eq("owner_id", user.id)
        .maybeSingle();

    if (institutionError) throw institutionError;

    if (!institution) {
      return NextResponse.json(
        { error: "Your institution workspace was not found." },
        { status: 404 }
      );
    }

    // 5. Confirm this student belongs to this institution.
    const { data: membership, error: membershipError } =
      await admin
        .from("institution_members")
        .select("id,student_id")
        .eq("institution_id", institution.id)
        .eq("student_id", studentId)
        .maybeSingle();

    if (membershipError) throw membershipError;

    if (!membership) {
      return NextResponse.json(
        {
          error: "This student is not a member of your institution.",
        },
        { status: 404 }
      );
    }

    // 6. Delete only the institution membership.
    // The student's DSC account and assessment history remain untouched.
    const { error: deleteError } = await admin
      .from("institution_members")
      .delete()
      .eq("id", membership.id)
      .eq("institution_id", institution.id);

    if (deleteError) throw deleteError;

    return NextResponse.json({
      success: true,
      message: "Student removed from your institution successfully.",
    });
  } catch (error) {
    console.error("Institution student removal failed:", error);

    return NextResponse.json(
      {
        error: "Could not remove this student. Please try again.",
      },
      { status: 500 }
    );
  }
}
