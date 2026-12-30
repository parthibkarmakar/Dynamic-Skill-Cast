
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

const APPLICATION_STATUSES = [
  "reviewing",
  "shortlisted",
  "interviewed",
  "selected",
  "rejected",
] as const;

type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function getAuthenticatedProfile() {
  const session = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await session.auth.getUser();

  if (authError || !user) {
    return {
      error: NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      ),
    };
  }

  if (!user.email_confirmed_at) {
    return {
      error: NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 }
      ),
    };
  }

  const admin = createSupabaseAdminClient();

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, full_name, role, account_status, is_suspended")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw profileError;

  if (
    !profile ||
    profile.account_status !== "approved" ||
    profile.is_suspended
  ) {
    return {
      error: NextResponse.json(
        { error: "Your account is not approved or is suspended." },
        { status: 403 }
      ),
    };
  }

  return { user, profile, admin };
}

// GET: Student job listings/applications or recruiter applications.
export async function GET() {
  try {
    const auth = await getAuthenticatedProfile();

    if (auth.error) return auth.error;

    const { user, profile, admin } = auth;

    if (profile.role === "student") {
      const { data: jobs, error: jobsError } = await admin
        .from("jobs")
        .select(
          "id, recruiter_id, title, description, required_skills, location, employment_type, created_at"
        )
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (jobsError) throw jobsError;

      const recruiterIds = [
        ...new Set((jobs || []).map((job) => job.recruiter_id)),
      ];

      const { data: recruiters, error: recruitersError } =
        recruiterIds.length
          ? await admin
              .from("profiles")
              .select("id, full_name")
              .in("id", recruiterIds)
          : { data: [], error: null };

      if (recruitersError) throw recruitersError;

      const recruiterNames = new Map(
        (recruiters || []).map((recruiter) => [
          recruiter.id,
          recruiter.full_name,
        ])
      );

      const jobsWithRecruiters = (jobs || []).map((job) => ({
        ...job,
        recruiter_name:
          recruiterNames.get(job.recruiter_id) || "Recruiting organization",
      }));

      const { data: applications, error: applicationsError } =
        await admin
          .from("job_applications")
          .select(
            "id, job_id, student_id, cover_letter, status, created_at, updated_at"
          )
          .eq("student_id", user.id)
          .order("created_at", { ascending: false });

      if (applicationsError) throw applicationsError;

      return NextResponse.json({
        jobs: jobsWithRecruiters,
        applications: applications || [],
      });
    }

    if (profile.role === "recruiter") {
      const { data: jobs, error: jobsError } = await admin
        .from("jobs")
        .select("id, title")
        .eq("recruiter_id", user.id);

      if (jobsError) throw jobsError;

      const jobIds = (jobs || []).map((job) => job.id);

      const { data: applications, error: applicationsError } =
        jobIds.length
          ? await admin
              .from("job_applications")
              .select(
                "id, job_id, student_id, cover_letter, status, created_at, updated_at"
              )
              .in("job_id", jobIds)
              .order("created_at", { ascending: false })
          : { data: [], error: null };

      if (applicationsError) throw applicationsError;

      const studentIds = [
        ...new Set(
          (applications || []).map((application) => application.student_id)
        ),
      ];

      const { data: students, error: studentsError } = studentIds.length
        ? await admin
            .from("profiles")
            .select("id, full_name, headline")
            .in("id", studentIds)
        : { data: [], error: null };

      if (studentsError) throw studentsError;

      const jobMap = new Map(
        (jobs || []).map((job) => [job.id, job.title])
      );

      const studentMap = new Map(
        (students || []).map((student) => [student.id, student])
      );

      const results = (applications || []).map((application) => ({
        ...application,
        job_title: jobMap.get(application.job_id) || "Job opening",
        student_name:
          studentMap.get(application.student_id)?.full_name || "Student",
        student_headline:
          studentMap.get(application.student_id)?.headline || "",
      }));

      return NextResponse.json({ applications: results });
    }

    return NextResponse.json(
      { error: "This account cannot access job applications." },
      { status: 403 }
    );
  } catch (error) {
    console.error("Applications GET error:", error);

    return NextResponse.json(
      { error: "Could not load applications." },
      { status: 500 }
    );
  }
}

// POST: Student applies for a job.
export async function POST(request: Request) {
  try {
    const auth = await getAuthenticatedProfile();

    if (auth.error) return auth.error;

    const { user, profile, admin } = auth;

    if (profile.role !== "student") {
      return NextResponse.json(
        { error: "Only students can apply for jobs." },
        { status: 403 }
      );
    }

    let body: {
      jobId?: unknown;
      coverLetter?: unknown;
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

    const coverLetter =
      typeof body.coverLetter === "string"
        ? body.coverLetter.trim()
        : "";

    if (!UUID_REGEX.test(jobId)) {
      return NextResponse.json(
        { error: "A valid job ID is required." },
        { status: 400 }
      );
    }

    if (coverLetter.length > 3000) {
      return NextResponse.json(
        { error: "Cover letter cannot exceed 3,000 characters." },
        { status: 400 }
      );
    }

    const { data: job, error: jobError } = await admin
      .from("jobs")
      .select("id, is_active")
      .eq("id", jobId)
      .maybeSingle();

    if (jobError) throw jobError;

    if (!job || !job.is_active) {
      return NextResponse.json(
        { error: "This job is unavailable or no longer accepting applications." },
        { status: 404 }
      );
    }

    const { data: application, error: insertError } = await admin
      .from("job_applications")
      .insert({
        job_id: jobId,
        student_id: user.id,
        cover_letter: coverLetter || null,
        status: "submitted",
      })
      .select(
        "id, job_id, student_id, cover_letter, status, created_at"
      )
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          { error: "You have already applied for this job." },
          { status: 409 }
        );
      }

      throw insertError;
    }

    return NextResponse.json(
      {
        message: "Your application was submitted successfully.",
        application,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Applications POST error:", error);

    return NextResponse.json(
      { error: "Could not submit your application." },
      { status: 500 }
    );
  }
}

// PATCH: Recruiter updates an application status.
export async function PATCH(request: Request) {
  try {
    const auth = await getAuthenticatedProfile();

    if (auth.error) return auth.error;

    const { user, profile, admin } = auth;

    if (profile.role !== "recruiter") {
      return NextResponse.json(
        { error: "Only recruiters can update application statuses." },
        { status: 403 }
      );
    }

    let body: {
      applicationId?: unknown;
      status?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const applicationId =
      typeof body.applicationId === "string"
        ? body.applicationId.trim()
        : "";

    const status = body.status;

    if (!UUID_REGEX.test(applicationId)) {
      return NextResponse.json(
        { error: "A valid application ID is required." },
        { status: 400 }
      );
    }

    if (
      typeof status !== "string" ||
      !APPLICATION_STATUSES.includes(status as ApplicationStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid application status." },
        { status: 400 }
      );
    }

    const { data: application, error: applicationError } =
      await admin
        .from("job_applications")
        .select("id, job_id")
        .eq("id", applicationId)
        .maybeSingle();

    if (applicationError) throw applicationError;

    if (!application) {
      return NextResponse.json(
        { error: "Application not found." },
        { status: 404 }
      );
    }

    const { data: job, error: jobError } = await admin
      .from("jobs")
      .select("id, recruiter_id")
      .eq("id", application.job_id)
      .maybeSingle();

    if (jobError) throw jobError;

    if (!job || job.recruiter_id !== user.id) {
      return NextResponse.json(
        { error: "You are not authorized to manage this application." },
        { status: 403 }
      );
    }

    const { data: updatedApplication, error: updateError } =
      await admin
        .from("job_applications")
        .update({ status })
        .eq("id", applicationId)
        .select(
          "id, job_id, student_id, cover_letter, status, created_at, updated_at"
        )
        .single();

    if (updateError) throw updateError;

    return NextResponse.json({
      message: "Application status updated successfully.",
      application: updatedApplication,
    });
  } catch (error) {
    console.error("Applications PATCH error:", error);

    return NextResponse.json(
      { error: "Could not update application status." },
      { status: 500 }
    );
  }
}
