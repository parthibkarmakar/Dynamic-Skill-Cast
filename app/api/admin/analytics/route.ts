
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function GET() {
  try {
    // 1. Authenticate administrator
    const session = await createSupabaseServerClient();

    const {
      data: { user },
    } = await session.auth.getUser();

    if (!user?.email) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Email verification required." },
        { status: 403 }
      );
    }

    const allowedEmails = (process.env.PLATFORM_ADMIN_EMAILS || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedEmails.includes(user.email.toLowerCase())) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const admin = createSupabaseAdminClient();

    const { data: adminProfile, error: profileError } = await admin
      .from("profiles")
      .select("id, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (
      profileError ||
      !adminProfile ||
      adminProfile.is_suspended ||
      adminProfile.account_status === "suspended"
    ) {
      return NextResponse.json(
        { error: "Administrator account could not be verified." },
        { status: 403 }
      );
    }

    // 2. Fetch all application records in pages
    const applications: {
      id: string;
      job_id: string;
      status: string;
      created_at: string;
    }[] = [];

    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await admin
        .from("job_applications")
        .select("id, job_id, status, created_at")
        .order("created_at", { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      applications.push(...(data || []));

      if (!data || data.length < pageSize) break;

      from += pageSize;
    }

    // 3. Fetch job records
    const jobs: {
      id: string;
      title: string;
      is_active: boolean;
      created_at: string;
    }[] = [];

    from = 0;

    while (true) {
      const { data, error } = await admin
        .from("jobs")
        .select("id, title, is_active, created_at")
        .order("created_at", { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      jobs.push(...(data || []));

      if (!data || data.length < pageSize) break;

      from += pageSize;
    }

    // 4. Recruitment statistics
    const statusCounts = {
      submitted: 0,
      reviewing: 0,
      shortlisted: 0,
      interviewed: 0,
      selected: 0,
      rejected: 0,
    };

    for (const application of applications) {
      if (application.status in statusCounts) {
        statusCounts[
          application.status as keyof typeof statusCounts
        ]++;
      }
    }

    const totalApplications = applications.length;

    // 5. Monthly activity for the last six months
    const monthlyActivity = [];

    const now = new Date();

    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1)
      );

      const nextDate = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
      );

      const start = date.getTime();
      const end = nextDate.getTime();

      const monthApplications = applications.filter((application) => {
        const timestamp = new Date(application.created_at).getTime();
        return timestamp >= start && timestamp < end;
      }).length;

      const monthJobs = jobs.filter((job) => {
        const timestamp = new Date(job.created_at).getTime();
        return timestamp >= start && timestamp < end;
      }).length;

      monthlyActivity.push({
        month: date.toLocaleDateString("en-US", {
          month: "short",
          timeZone: "UTC",
        }),
        applications: monthApplications,
        jobs: monthJobs,
      });
    }

    // 6. Top jobs by application count
    const applicationCounts = new Map<string, number>();

    for (const application of applications) {
      applicationCounts.set(
        application.job_id,
        (applicationCounts.get(application.job_id) || 0) + 1
      );
    }

    const topJobs = jobs
      .map((job) => ({
        id: job.id,
        title: job.title,
        isActive: job.is_active,
        applications: applicationCounts.get(job.id) || 0,
      }))
      .filter((job) => job.applications > 0)
      .sort((a, b) => b.applications - a.applications)
      .slice(0, 5);

    // 7. Job statistics
    const totalJobs = jobs.length;
    const activeJobs = jobs.filter((job) => job.is_active).length;
    const inactiveJobs = totalJobs - activeJobs;

    return NextResponse.json({
      success: true,

      recruitment: {
        totalApplications,
        submitted: statusCounts.submitted,
        reviewing: statusCounts.reviewing,
        shortlisted: statusCounts.shortlisted,
        interviewed: statusCounts.interviewed,
        selected: statusCounts.selected,
        rejected: statusCounts.rejected,
      },

      jobs: {
        total: totalJobs,
        active: activeJobs,
        inactive: inactiveJobs,
      },

      monthlyActivity,
      topJobs,
    });
  } catch (error) {
    console.error("Admin analytics API error:", error);

    return NextResponse.json(
      { error: "Could not load platform analytics." },
      { status: 500 }
    );
  }
}
