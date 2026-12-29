
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // 1. Authenticate recruiter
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
        { error: "Please verify your email before creating jobs." },
        { status: 403 }
      );
    }

    // 2. Check recruiter approval and suspension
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

    // 3. Parse request body
    let body: {
      title?: unknown;
      description?: unknown;
      requiredSkills?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    // 4. Validate and normalize required skills
    const rawSkills = Array.isArray(body.requiredSkills)
      ? body.requiredSkills
      : [];

    const requiredSkills = [
      ...new Set(
        rawSkills
          .filter(
            (skill): skill is string =>
              typeof skill === "string"
          )
          .map((skill) => skill.trim())
          .filter(Boolean)
      ),
    ];

    if (
      title.length < 3 ||
      title.length > 120 ||
      description.length < 20 ||
      description.length > 5000 ||
      requiredSkills.length < 1 ||
      requiredSkills.length > 25 ||
      requiredSkills.some((skill) => skill.length > 80)
    ) {
      return NextResponse.json(
        {
          error:
            "Add a title (3–120 characters), a description (20–5,000 characters) and 1–25 unique required skills (maximum 80 characters each).",
        },
        { status: 400 }
      );
    }

    // 5. Create job using the authenticated recruiter session
    const { data: job, error: jobError } = await session
      .from("jobs")
      .insert({
        recruiter_id: user.id,
        title,
        description,
        required_skills: requiredSkills,
        is_active: true,
      })
      .select("id,title,description,required_skills,is_active,created_at")
      .single();

    if (jobError) throw jobError;

    return NextResponse.json(
      { job },
      { status: 201 }
    );
  } catch (error) {
    console.error("Job creation failed:", error);

    return NextResponse.json(
      { error: "Could not create job. Please try again." },
      { status: 500 }
    );
  }
}
