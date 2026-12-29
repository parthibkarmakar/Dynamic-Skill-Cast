
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function authorizeRecruiter() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      supabase,
      user: null,
      response: NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      ),
    };
  }

  if (!user.email_confirmed_at) {
    return {
      supabase,
      user: null,
      response: NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 }
      ),
    };
  }

  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select("role,account_status,is_suspended")
      .eq("id", user.id)
      .maybeSingle();

  if (profileError) {
    throw profileError;
  }

  if (
    !profile ||
    profile.role !== "recruiter" ||
    profile.account_status !== "approved" ||
    profile.is_suspended
  ) {
    return {
      supabase,
      user: null,
      response: NextResponse.json(
        { error: "Approved recruiter access is required." },
        { status: 403 }
      ),
    };
  }

  return {
    supabase,
    user,
    response: null,
  };
}

function validJobId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

async function readRequestBody(request: Request) {
  try {
    const body = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return null;
    }

    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

// EDIT JOB / CLOSE JOB / REOPEN JOB
export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { supabase, user, response } =
      await authorizeRecruiter();

    if (response) return response;
    if (!user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!validJobId(id)) {
      return NextResponse.json(
        { error: "Invalid job ID." },
        { status: 400 }
      );
    }

    const body = await readRequestBody(request);

    if (!body) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};

    // Close or reopen a job
    if (body.action === "close" || body.action === "reopen") {
      updates.is_active = body.action === "reopen";
    } else {
      // Edit job details
      if (body.title !== undefined) {
        if (typeof body.title !== "string") {
          return NextResponse.json(
            { error: "Job title must be text." },
            { status: 400 }
          );
        }

        const title = body.title.trim();

        if (title.length < 3 || title.length > 120) {
          return NextResponse.json(
            {
              error:
                "Job title must be between 3 and 120 characters.",
            },
            { status: 400 }
          );
        }

        updates.title = title;
      }

      if (body.description !== undefined) {
        if (typeof body.description !== "string") {
          return NextResponse.json(
            { error: "Job description must be text." },
            { status: 400 }
          );
        }

        const description = body.description.trim();

        if (
          description.length < 20 ||
          description.length > 5000
        ) {
          return NextResponse.json(
            {
              error:
                "Description must be between 20 and 5000 characters.",
            },
            { status: 400 }
          );
        }

        updates.description = description;
      }

      if (body.requiredSkills !== undefined) {
        if (
          !Array.isArray(body.requiredSkills) ||
          !body.requiredSkills.every(
            (skill) => typeof skill === "string"
          )
        ) {
          return NextResponse.json(
            { error: "Required skills must be an array of text values." },
            { status: 400 }
          );
        }

        const skills = [
          ...new Set(
            body.requiredSkills
              .map((skill: string) => skill.trim())
              .filter(Boolean)
          ),
        ];

        if (
          skills.length < 1 ||
          skills.length > 25 ||
          skills.some((skill) => skill.length > 80)
        ) {
          return NextResponse.json(
            {
              error:
                "Provide between 1 and 25 unique skills, each up to 80 characters.",
            },
            { status: 400 }
          );
        }

        updates.required_skills = skills;
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid changes provided." },
        { status: 400 }
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data: job, error: updateError } = await supabase
      .from("jobs")
      .update(updates)
      .eq("id", id)
      .eq("recruiter_id", user.id)
      .select(
        "id,title,description,required_skills,is_active,updated_at"
      )
      .maybeSingle();

    if (updateError) throw updateError;

    if (!job) {
      return NextResponse.json(
        { error: "Job not found or you do not own this job." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      job,
    });
  } catch (error) {
    console.error("Job update failed:", error);

    return NextResponse.json(
      { error: "Could not update job. Please try again." },
      { status: 500 }
    );
  }
}

// DELETE JOB
export async function DELETE(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { supabase, user, response } =
      await authorizeRecruiter();

    if (response) return response;
    if (!user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!validJobId(id)) {
      return NextResponse.json(
        { error: "Invalid job ID." },
        { status: 400 }
      );
    }

    const { data: deletedJob, error: deleteError } =
      await supabase
        .from("jobs")
        .delete()
        .eq("id", id)
        .eq("recruiter_id", user.id)
        .select("id")
        .maybeSingle();

    if (deleteError) throw deleteError;

    if (!deletedJob) {
      return NextResponse.json(
        { error: "Job not found or you do not own this job." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Job deleted successfully.",
    });
  } catch (error) {
    console.error("Job deletion failed:", error);

    return NextResponse.json(
      { error: "Could not delete job. Please try again." },
      { status: 500 }
    );
  }
}
