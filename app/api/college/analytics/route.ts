
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = [
  "submitted",
  "reviewing",
  "shortlisted",
  "interviewed",
  "selected",
  "rejected",
] as const;

export async function GET() {
  try {
    const session = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await session.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 },
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 },
      );
    }

    const admin = createSupabaseAdminClient();

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "college" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved college access is required." },
        { status: 403 },
      );
    }

    const { data: institution, error: institutionError } = await admin
      .from("institutions")
      .select("id, name")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (institutionError) throw institutionError;

    if (!institution) {
      return NextResponse.json({
        institution: null,
        overview: {
          totalStudents: 0,
          placedStudents: 0,
          placementRate: 0,
          totalApplications: 0,
          activeJobs: 0,
        },
        pipeline: STATUSES.map((status) => ({
          status,
          count: 0,
        })),
        batches: [],
        jobs: [],
        recruiters: [],
      });
    }

    const { data: members, error: membersError } = await admin
      .from("institution_members")
      .select("student_id, batch_year")
      .eq("institution_id", institution.id);

    if (membersError) throw membersError;

    const memberIds = (members || []).map(
      (member) => member.student_id,
    );

    const batchByStudent = new Map(
      (members || []).map((member) => [
        member.student_id,
        member.batch_year,
      ]),
    );

    if (memberIds.length === 0) {
      return NextResponse.json({
        institution,
        overview: {
          totalStudents: 0,
          placedStudents: 0,
          placementRate: 0,
          totalApplications: 0,
          activeJobs: 0,
        },
        pipeline: STATUSES.map((status) => ({
          status,
          count: 0,
        })),
        batches: [],
        jobs: [],
        recruiters: [],
      });
    }

    const [
      { data: applications, error: applicationsError },
      { count: activeJobs, error: jobsError },
    ] = await Promise.all([
      admin
        .from("job_applications")
        .select("id, job_id, student_id, status, created_at")
        .in("student_id", memberIds)
        .order("created_at", { ascending: false }),

      admin
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
    ]);

    if (applicationsError) throw applicationsError;
    if (jobsError) throw jobsError;

    const allApplications = applications || [];

    const pipeline = STATUSES.map((status) => ({
      status,
      count: allApplications.filter(
        (application) => application.status === status,
      ).length,
    }));

    const placedStudentIds = new Set(
      allApplications
        .filter((application) => application.status === "selected")
        .map((application) => application.student_id),
    );

    const batchStats = new Map<
      string,
      { totalStudents: number; placedStudents: Set<string> }
    >();

    for (const member of members || []) {
      const year = String(member.batch_year || "Not set");

      if (!batchStats.has(year)) {
        batchStats.set(year, {
          totalStudents: 0,
          placedStudents: new Set<string>(),
        });
      }

      batchStats.get(year)!.totalStudents += 1;
    }

    for (const studentId of placedStudentIds) {
      const year = String(batchByStudent.get(studentId) || "Not set");
      batchStats.get(year)?.placedStudents.add(studentId);
    }

    const batches = Array.from(batchStats.entries())
      .map(([year, stats]) => ({
        year,
        totalStudents: stats.totalStudents,
        placedStudents: stats.placedStudents.size,
        placementRate: stats.totalStudents
          ? Math.round(
              (stats.placedStudents.size / stats.totalStudents) * 100,
            )
          : 0,
      }))
      .sort((a, b) => a.year.localeCompare(b.year));

    const jobIds = [
      ...new Set(allApplications.map((application) => application.job_id)),
    ];

    const { data: jobs, error: jobDetailsError } = jobIds.length
      ? await admin
          .from("jobs")
          .select("id, title, recruiter_id, location, employment_type")
          .in("id", jobIds)
      : { data: [], error: null };

    if (jobDetailsError) throw jobDetailsError;

    const jobMap = new Map(
      (jobs || []).map((job) => [job.id, job]),
    );

    const recruiterIds = [
      ...new Set((jobs || []).map((job) => job.recruiter_id)),
    ];

    const { data: recruiterProfiles, error: recruiterError } =
      recruiterIds.length
        ? await admin
            .from("profiles")
            .select("id, full_name")
            .in("id", recruiterIds)
        : { data: [], error: null };

    if (recruiterError) throw recruiterError;

    const recruiterMap = new Map(
      (recruiterProfiles || []).map((recruiter) => [
        recruiter.id,
        recruiter.full_name || "Recruiter",
      ]),
    );

    const jobStats = new Map<
      string,
      {
        title: string;
        recruiter: string;
        applications: number;
        selected: number;
      }
    >();

    const recruiterStats = new Map<
      string,
      {
        name: string;
        applications: number;
        selected: number;
        jobs: Set<string>;
      }
    >();

    for (const application of allApplications) {
      const job = jobMap.get(application.job_id);
      if (!job) continue;

      const recruiterName =
        recruiterMap.get(job.recruiter_id) || "Recruiter";

      if (!jobStats.has(job.id)) {
        jobStats.set(job.id, {
          title: job.title,
          recruiter: recruiterName,
          applications: 0,
          selected: 0,
        });
      }

      const jobStat = jobStats.get(job.id)!;
      jobStat.applications += 1;

      if (application.status === "selected") {
        jobStat.selected += 1;
      }

      if (!recruiterStats.has(job.recruiter_id)) {
        recruiterStats.set(job.recruiter_id, {
          name: recruiterName,
          applications: 0,
          selected: 0,
          jobs: new Set<string>(),
        });
      }

      const recruiterStat = recruiterStats.get(job.recruiter_id)!;
      recruiterStat.applications += 1;
      recruiterStat.jobs.add(job.id);

      if (application.status === "selected") {
        recruiterStat.selected += 1;
      }
    }

    return NextResponse.json({
      institution,
      overview: {
        totalStudents: members?.length || 0,
        placedStudents: placedStudentIds.size,
        placementRate: members?.length
          ? Math.round(
              (placedStudentIds.size / members.length) * 100,
            )
          : 0,
        totalApplications: allApplications.length,
        activeJobs: activeJobs || 0,
      },
      pipeline,
      batches,
      jobs: Array.from(jobStats.entries())
        .map(([id, stats]) => ({ id, ...stats }))
        .sort((a, b) => b.applications - a.applications),
      recruiters: Array.from(recruiterStats.entries())
        .map(([id, stats]) => ({
          id,
          name: stats.name,
          applications: stats.applications,
          selected: stats.selected,
          jobs: stats.jobs.size,
        }))
        .sort((a, b) => b.applications - a.applications),
    });
  } catch (error) {
    console.error("College analytics error:", error);

    return NextResponse.json(
      { error: "Could not load placement analytics." },
      { status: 500 },
    );
  }
}
