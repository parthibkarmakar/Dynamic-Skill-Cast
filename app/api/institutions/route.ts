import { randomBytes } from "node:crypto";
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
        p?.role !== "college" ||
        p.account_status !== "approved" ||
        p.is_suspended
    )
      return NextResponse.json(
        { error: "Approved College / TPO access is required." },
        { status: 403 },
      );
    const body = await request.json();
    const name = String(body.name || "").trim();
    if (name.length < 3 || name.length > 160)
      return NextResponse.json(
        { error: "Institution name must be between 3 and 160 characters." },
        { status: 400 },
      );
    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("institutions")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();
    if (existing)
      return NextResponse.json(
        { error: "Your institution workspace already exists." },
        { status: 409 },
      );
    const inviteCode = randomBytes(4).toString("hex").toUpperCase();
    const { data: institution, error } = await admin
      .from("institutions")
      .insert({ owner_id: user.id, name, invite_code: inviteCode })
      .select("id,name,invite_code")
      .single();
    if (error) throw error;
    return NextResponse.json({ institution });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Could not create institution." },
      { status: 500 },
    );
  }
}
