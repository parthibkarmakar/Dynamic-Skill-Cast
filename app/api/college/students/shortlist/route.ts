
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export async function PATCH(request: Request) {
  try {
    const session = await createSupabaseServerClient();

    const {
      data: { user },
    } = await session.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    // Verify College / TPO permissions.
    const { data: profile, error: profileError } = await session
      .from("profiles")
      .select("role, account_status, is_suspended")
      .eq("id", user.id)
      .single();

    if (
      profileError ||
      profile?.role !== "college" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved College / TPO access is required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const studentId = String(body.studentId || "");
    const shortlisted = body.shortlisted;

    if (!/^[0-9a-f-]{36}$/i.test(studentId)) {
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

    // Find the institution owned by this TPO.
    const { data: institution, error: institutionError } = await admin
      .from("institutions")
      .select("id, name")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (institutionError) throw institutionError;

    if (!institution) {
      return NextResponse.json(
        { error: "Create your institution workspace first." },
        { status: 404 }
      );
    }

    // Confirm that this student belongs to this institution.
    const { data: membership, error: membershipError } = await admin
      .from("institution_members")
      .select("id")
      .eq("institution_id", institution.id)
      .eq("student_id", studentId)
      .maybeSingle();

    if (membershipError) throw membershipError;

    if (!membership) {
      return NextResponse.json(
        { error: "This student is not a member of your institution." },
        { status: 404 }
      );
    }

    // Update shortlist status.
    const { error: updateError } = await admin
      .from("institution_members")
      .update({
        is_shortlisted: shortlisted,
        shortlisted_at: shortlisted ? new Date().toISOString() : null,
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
  } catch (error: any) {
    console.error("Institution shortlist update failed:", error);

    return NextResponse.json(
      { error: error.message || "Could not update institution shortlist." },
      { status: 500 }
    );
  }
}
