
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    // 1. Verify authentication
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

    // 2. Verify recruiter account
    const { data: profile, error: profileError } =
      await session
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "recruiter" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved recruiter access is required." },
        { status: 403 }
      );
    }

    // 3. Validate request
    let body: {
      jobId?: unknown;
      studentId?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const jobId =
      typeof body.jobId === "string" ? body.jobId.trim() : "";

    const studentId =
      typeof body.studentId === "string"
        ? body.studentId.trim()
        : "";

    if (!uuidPattern.test(jobId) || !uuidPattern.test(studentId)) {
      return NextResponse.json(
        { error: "Invalid job or candidate ID." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Confirm that the job belongs to this recruiter
    // and is currently active.
    const { data: job, error: jobError } = await admin
      .from("jobs")
      .select("id")
      .eq("id", jobId)
      .eq("recruiter_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (jobError) throw jobError;

    if (!job) {
      return NextResponse.json(
        { error: "Active job opening not found." },
        { status: 404 }
      );
    }

    // 5. Only approved, public and non-suspended students
    // can be saved by recruiters.
    const { data: student, error: studentError } = await admin
      .from("profiles")
      .select("id")
      .eq("id", studentId)
      .eq("role", "student")
      .eq("account_status", "approved")
      .eq("is_profile_public", true)
      .eq("is_suspended", false)
      .maybeSingle();

    if (studentError) throw studentError;

    if (!student) {
      return NextResponse.json(
        { error: "Candidate profile is not available." },
        { status: 404 }
      );
    }

    // 6. Check institution membership and TPO shortlisting.
    const { data: memberships, error: membershipError } =
      await admin
        .from("institution_members")
        .select("student_id,is_shortlisted")
        .eq("student_id", student.id);

    if (membershipError) throw membershipError;

    // Independent students are eligible.
    // Institution-affiliated students must be shortlisted
    // by every institution in which they are registered.
    const hasUnapprovedMembership = (memberships || []).some(
      (membership) => !membership.is_shortlisted
    );

    if (hasUnapprovedMembership) {
      return NextResponse.json(
        {
          error:
            "This candidate has not been shortlisted by their institution.",
        },
        { status: 403 }
      );
    }

    // 7. Save candidate to recruiter shortlist.
    const { error: saveError } = await admin
      .from("shortlists")
      .upsert(
        {
          job_id: job.id,
          recruiter_id: user.id,
          student_id: student.id,
          status: "saved",
        },
        {
          onConflict: "job_id,student_id",
        }
      );

    if (saveError) throw saveError;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Recruiter shortlist failed:", error);

    return NextResponse.json(
      { error: "Could not save candidate. Please try again." },
      { status: 500 }
    );
  }
}
