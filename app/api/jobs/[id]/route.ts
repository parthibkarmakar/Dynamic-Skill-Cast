
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function authorizeRecruiter() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabase,
      user: null,
      response: NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      ),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, account_status, is_suspended")
    .eq("id", user.id)
    .single();

  if (
    profile?.role !== "recruiter" ||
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
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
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

    const { id } = await params;

    if (!validJobId(id)) {
      return NextResponse.json(
        { error: "Invalid job ID." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const updates: Record<string, unknown> = {};

    // Close or reopen a job
    if (body.action === "close" || body.action === "reopen") {
      updates.is_active = body.action === "reopen";
    } else {
      // Edit job details
      if (body.title !== undefined) {
        const title = String(body.title).trim();

        if (title.length < 3 || title.length > 120) {
          return NextResponse.json(
            { error: "Job title must be between 3 and 120 characters." },
            { status: 400 }
          );
        }

        updates.title = title;
      }

      if (body.description !== undefined) {
        const description = String(body.description).trim();

        if (
          description.length < 20 ||
          description.length > 5000
        ) {
          return NextResponse.json(
            { error: "Description must be between 20 and 5000 characters." },
            { status: 400 }
          );
        }

        updates.description = description;
      }

      if (body.requiredSkills !== undefined) {
        if (!Array.isArray(body.requiredSkills)) {
          return NextResponse.json(
            { error: "Required skills must be an array." },
            { status: 400 }
          );
        }

        const skills = body.requiredSkills
          .map((skill: unknown) => String(skill).trim())
          .filter(Boolean);

        if (
          skills.length < 1 ||
          skills.length > 25 ||
          skills.some((skill: string) => skill.length > 80)
        ) {
          return NextResponse.json(
            { error: "Provide between 1 and 25 valid skills." },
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

    const { data: job, error } = await supabase
      .from("jobs")
      .update(updates)
      .eq("id", id)
      .eq("recruiter_id", user!.id)
      .select("id,title,description,required_skills,is_active,updated_at")
      .maybeSingle();

    if (error) throw error;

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
  } catch (error: any) {
    console.error("Job update failed:", error);

    return NextResponse.json(
      { error: error.message || "Could not update job." },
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

    const { id } = await params;

    if (!validJobId(id)) {
      return NextResponse.json(
        { error: "Invalid job ID." },
        { status: 400 }
      );
    }

    const { data: deletedJob, error } = await supabase
      .from("jobs")
      .delete()
      .eq("id", id)
      .eq("recruiter_id", user!.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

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
  } catch (error: any) {
    console.error("Job deletion failed:", error);

    return NextResponse.json(
      { error: error.message || "Could not delete job." },
      { status: 500 }
    );
  }
}
