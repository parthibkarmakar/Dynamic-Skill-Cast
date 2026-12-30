
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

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
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Email verification required." },
        { status: 403 }
      );
    }

    const admin = createSupabaseAdminClient();

    const { data: recruiter, error: recruiterError } = await admin
      .from("profiles")
      .select("role, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (recruiterError) throw recruiterError;

    if (
      !recruiter ||
      recruiter.role !== "recruiter" ||
      recruiter.account_status !== "approved" ||
      recruiter.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved recruiter access is required." },
        { status: 403 }
      );
    }

    // Only approved, public and non-suspended students.
    const { data: profiles, error: profilesError } = await admin
      .from("profiles")
      .select("id, full_name, headline")
      .eq("role", "student")
      .eq("account_status", "approved")
      .eq("is_profile_public", true)
      .eq("is_suspended", false);

    if (profilesError) throw profilesError;

    const studentIds = (profiles || []).map((student) => student.id);

    if (!studentIds.length) {
      return NextResponse.json({
        candidates: [],
        institutions: [],
        batches: [],
      });
    }

    const [
      { data: analyses, error: analysesError },
      { data: memberships, error: membershipsError },
    ] = await Promise.all([
      admin
        .from("repository_analyses")
        .select(
          "id, user_id, repo_full_name, readiness_score, skills, created_at"
        )
        .in("user_id", studentIds)
        .order("created_at", { ascending: false }),

      admin
        .from("institution_members")
        .select("student_id, institution_id, batch_year, is_shortlisted")
        .in("student_id", studentIds),
    ]);

    if (analysesError) throw analysesError;
    if (membershipsError) throw membershipsError;

    const institutionIds = [
      ...new Set(
        (memberships || []).map((membership) => membership.institution_id)
      ),
    ];

    const { data: institutions, error: institutionsError } =
      institutionIds.length
        ? await admin
            .from("institutions")
            .select("id, name")
            .in("id", institutionIds)
        : { data: [], error: null };

    if (institutionsError) throw institutionsError;

    const institutionNameById = new Map(
      (institutions || []).map((institution) => [
        institution.id,
        institution.name,
      ])
    );

    const membershipsByStudent = new Map<string, any[]>();

    for (const membership of memberships || []) {
      const existing =
        membershipsByStudent.get(membership.student_id) || [];

      existing.push(membership);
      membershipsByStudent.set(membership.student_id, existing);
    }

    const latestAnalysisByStudent = new Map<string, any>();

    for (const analysis of analyses || []) {
      if (!latestAnalysisByStudent.has(analysis.user_id)) {
        latestAnalysisByStudent.set(analysis.user_id, analysis);
      }
    }

    const candidates = (profiles || [])
      .flatMap((student) => {
        const studentMemberships =
          membershipsByStudent.get(student.id) || [];

        // Follow the existing candidate-matching eligibility rule.
        if (
          studentMemberships.some(
            (membership) => !membership.is_shortlisted
          )
        ) {
          return [];
        }

        const analysis = latestAnalysisByStudent.get(student.id);

        if (!analysis) return [];

        const membership = studentMemberships[0];

        const institutionName = membership
          ? institutionNameById.get(membership.institution_id) ||
            "Institution"
          : "Independent / Not affiliated";

        const skills = Array.isArray(analysis.skills)
          ? analysis.skills
              .map((skill: any) => {
                if (typeof skill === "string") return skill;
                return typeof skill?.name === "string"
                  ? skill.name
                  : "";
              })
              .filter(Boolean)
          : [];

        return [
          {
            id: student.id,
            name: student.full_name || "Student",
            headline: student.headline || "",
            institutionName,
            batchYear: membership?.batch_year ?? null,
            readinessScore: Number(analysis.readiness_score) || 0,
            repository: analysis.repo_full_name || "",
            skills,
            assessedAt: analysis.created_at,
          },
        ];
      })
      .sort(
        (a, b) => b.readinessScore - a.readinessScore
      );

    const availableInstitutions = [
      ...new Set(
        candidates
          .map((candidate) => candidate.institutionName)
          .filter(
            (name) => name !== "Independent / Not affiliated"
          )
      ),
    ].sort();

    const availableBatches = [
      ...new Set(
        candidates
          .map((candidate) => candidate.batchYear)
          .filter((year): year is number => year !== null)
      ),
    ].sort((a, b) => b - a);

    return NextResponse.json({
      candidates,
      institutions: availableInstitutions,
      batches: availableBatches,
    });
  } catch (error) {
    console.error("Advanced candidate filtering API error:", error);

    return NextResponse.json(
      { error: "Could not load candidate directory." },
      { status: 500 }
    );
  }
}
