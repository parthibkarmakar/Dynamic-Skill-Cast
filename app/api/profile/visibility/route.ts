import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
export async function PATCH(request: Request) {
  try {
    const s = await createSupabaseServerClient();
    const {
      data: { user },
    } = await s.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data: profile } = await s
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .single();

    if (
        profile?.role !== "student" ||
        profile.account_status !== "approved" ||
        profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved, active student access is required." },
        { status: 403 },
      );
    }
    const body = await request.json();
    if (typeof body.isProfilePublic !== "boolean")
      return NextResponse.json(
        { error: "Visibility must be true or false." },
        { status: 400 },
      );
    const { error } = await s
      .from("profiles")
      .update({ is_profile_public: body.isProfilePublic })
      .eq("id", user.id);
    if (error) throw error;
    return NextResponse.json({
      success: true,
      isProfilePublic: body.isProfilePublic,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Could not update profile visibility." },
      { status: 500 },
    );
  }
}
