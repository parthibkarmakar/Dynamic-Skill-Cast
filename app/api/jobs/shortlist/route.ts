import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
export async function POST(request: Request) {
  try {
    const s = await createSupabaseServerClient();
    const {
      data: { user },
    } = await s.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data: p } = await s
      .from("profiles")
      .select("role,account_status,is_suspended")
      .eq("id", user.id)
      .single();
    if (
        p?.role !== "recruiter" ||
        p.account_status !== "approved" ||
        p.is_suspended
    )
      return NextResponse.json(
        { error: "Approved recruiter access is required." },
        { status: 403 },
      );
    const body = await request.json();
    const admin = createSupabaseAdminClient();
    const { data: job } = await admin
      .from("jobs")
      .select("id")
      .eq("id", String(body.jobId || ""))
      .eq("recruiter_id", user.id)
      .maybeSingle();
    if (!job)
      return NextResponse.json(
        { error: "Job opening not found." },
        { status: 404 },
      );
    const { data: student } = await admin
      .from("profiles")
      .select("id")
      .eq("id", String(body.studentId || ""))
      .eq("role", "student")
      .eq("account_status", "approved")
      .eq("is_profile_public", true)
      .eq("is_suspended", false)
      .maybeSingle();
    if (!student)
      return NextResponse.json(
        { error: "Candidate profile is not available." },
        { status: 404 },
      );
    const { error } = await admin
      .from("shortlists")
      .upsert(
        {
          job_id: job.id,
          recruiter_id: user.id,
          student_id: student.id,
          status: "saved",
        },
        { onConflict: "job_id,student_id" },
      );
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Could not save candidate." },
      { status: 500 },
    );
  }
}
