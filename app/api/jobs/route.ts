import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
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
      .select("role,account_status, is_suspended")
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
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const requiredSkills = Array.isArray(body.requiredSkills)
      ? body.requiredSkills
          .map((x: any) => String(x).trim())
          .filter(Boolean)
          .slice(0, 25)
      : [];
    if (
      title.length < 3 ||
      title.length > 120 ||
      description.length < 20 ||
      description.length > 5000 ||
      !requiredSkills.length ||
      requiredSkills.some((skill: string) => !skill || skill.length > 80)
    )
      return NextResponse.json(
        {
          error:
            "Add a title (3–120 characters), a description (20–5,000 characters) and up to 25 required skills (1–80 characters each).",
        },
        { status: 400 },
      );
    const { data: job, error } = await s
      .from("jobs")
      .insert({
        recruiter_id: user.id,
        title,
        description,
        required_skills: requiredSkills,
        is_active: true,
      })
      .select("id,title,required_skills,is_active,created_at")
      .single();
    if (error) throw error;
    return NextResponse.json({ job });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Could not create job." },
      { status: 500 },
    );
  }
}
