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
        p?.role !== "student" ||
        p.account_status !== "approved" ||
        p.is_suspended
    )
      return NextResponse.json(
        { error: "Approved student access is required." },
        { status: 403 },
      );
    const body = await request.json();
    if (body.consent !== true)
      return NextResponse.json(
        {
          error:
            "Please confirm that you agree to share your profile and assessment summaries with the institution.",
        },
        { status: 400 },
      );
    const invite = String(body.inviteCode || "")
      .trim()
      .toUpperCase();
    const batchYear = Number(body.batchYear);
    if (
      !Number.isInteger(batchYear) ||
      batchYear < new Date().getFullYear() - 2 ||
      batchYear > new Date().getFullYear() + 8
    )
      return NextResponse.json(
        { error: "Enter a valid expected graduation year." },
        { status: 400 },
      );
    if (!invite)
      return NextResponse.json(
        { error: "Enter an invite code." },
        { status: 400 },
      );
    const admin = createSupabaseAdminClient();
    const { data: institution } = await admin
      .from("institutions")
      .select("id,name")
      .eq("invite_code", invite)
      .maybeSingle();
    if (!institution)
      return NextResponse.json(
        { error: "That invite code was not found." },
        { status: 404 },
      );
    const { error } = await admin
      .from("institution_members")
      .upsert(
        {
          institution_id: institution.id,
          student_id: user.id,
          batch_year: batchYear,
          consented_at: new Date().toISOString(),
        },
        { onConflict: "student_id" },
      );
    if (error) throw error;
    return NextResponse.json({ institutionName: institution.name });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Could not join institution." },
      { status: 500 },
    );
  }
}
