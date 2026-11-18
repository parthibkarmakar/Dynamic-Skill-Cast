import { NextResponse } from "next/server";
import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase-server";

export async function POST() {
  try {
    const session = await createSupabaseServerClient();
    const { data: { user } } = await session.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data: profile } = await session.from("profiles").select("role,account_status").eq("id", user.id).single();
    if (profile?.role !== "student" || profile.account_status !== "approved") {
      return NextResponse.json({ error: "Approved student access is required." }, { status: 403 });
    }
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("institution_members").delete().eq("student_id", user.id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Could not leave institution." }, { status: 500 });
  }
}
