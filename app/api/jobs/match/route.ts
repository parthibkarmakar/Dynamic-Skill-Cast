
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";
import {
  matchCandidatesToJob,
  type SkillEvidence,
} from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

type StoredSkill = SkillEvidence & {
  name: string;
  score: number;
};

export async function POST(request: Request) {
  try {
    // 1. Verify recruiter authentication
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
        { error: "Please verify your email before using candidate matching." },
        { status: 403 }
      );
    }

    // 2. Verify recruiter role and account status
    const { data: profile, error: profileLookupError } =
      await session
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileLookupError) throw profileLookupError;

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

    // 3. Validate request body
    let body: { jobId?: unknown };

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

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(jobId)) {
      return NextResponse.json(
        { error: "Choose a valid job opening." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Verify that the job belongs to this recruiter and is active
    const { data: job, error: jobError } = await admin
      .from("jobs")
      .select("id,title,description,required_skills,is_active")
      .eq("id", jobId)
      .eq("recruiter_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (jobError) throw jobError;

    if (!job) {
      return NextResponse.json(
        { error: "Active job opening not found." },
        { status: 404 }
      );
    }

    // 5. Only approved, public and non-suspended students
    // are considered for matching.
    const { data: profiles, error: studentProfileError } =
      await admin
        .from("profiles")
        .select("id,full_name,headline")
        .eq("role", "student")
        .eq("account_status", "approved")
        .eq("is_profile_public", true)
        .eq("is_suspended", false)
        .limit(40);

    if (studentProfileError) throw studentProfileError;

    const studentIds = (profiles || []).map(
      (student) => student.id
    );

    if (!studentIds.length) {
      return NextResponse.json({ matches: [] });
    }

    // 6. Check institution membership and TPO shortlist approval.
    const { data: memberships, error: membershipError } =
      await admin
        .from("institution_members")
        .select("student_id,is_shortlisted,institutions(name)")
        .in("student_id", studentIds);

    if (membershipError) throw membershipError;

    const membershipsByStudent = new Map<string, any[]>();

    for (const membership of memberships || []) {
      const current =
        membershipsByStudent.get(membership.student_id) || [];

      current.push(membership);
      membershipsByStudent.set(membership.student_id, current);
    }

    // Independent students remain eligible.
    // Students affiliated with institutions must be shortlisted
    // by each institution in which they are registered.
    const eligibleProfiles = (profiles || []).flatMap(
      (student) => {
        const studentMemberships =
          membershipsByStudent.get(student.id) || [];

        if (
          studentMemberships.some(
            (membership) => !membership.is_shortlisted
          )
        ) {
          return [];
        }

        let institutionName = "Independent / Not affiliated";

        if (studentMemberships.length > 0) {
          const institutionRelation =
            studentMemberships[0].institutions;

          institutionName = Array.isArray(institutionRelation)
            ? institutionRelation[0]?.name || "Institution"
            : institutionRelation?.name || "Institution";
        }

        return [
          {
            ...student,
            institutionName,
          },
        ];
      }
    );

    if (!eligibleProfiles.length) {
      return NextResponse.json({ matches: [] });
    }

    const eligibleStudentIds = eligibleProfiles.map(
      (student) => student.id
    );

    // 7. Load recent repository assessment evidence.
    const { data: analyses, error: analysisError } =
      await admin
        .from("repository_analyses")
        .select(
          "user_id,repo_full_name,summary,readiness_score,skills,created_at"
        )
        .in("user_id", eligibleStudentIds)
        .order("created_at", { ascending: false })
        .limit(1000);

    if (analysisError) throw analysisError;

    const grouped = new Map<string, any[]>();

    for (const analysis of analyses || []) {
      const group = grouped.get(analysis.user_id) || [];

      if (group.length < 5) {
        group.push(analysis);
      }

      grouped.set(analysis.user_id, group);
    }

    // 8. Build candidate evidence from eligible profiles only.
    const candidates = eligibleProfiles.flatMap((student) => {
      const evidence = grouped.get(student.id) || [];

      if (!evidence.length) return [];

      const skillMap = new Map<string, StoredSkill>();

      for (const assessment of evidence) {
        for (const raw of (
          Array.isArray(assessment.skills)
            ? assessment.skills
            : []
        ) as StoredSkill[]) {
          const key = String(raw.name || "")
            .trim()
            .toLowerCase();

          if (!key) continue;

          const existing = skillMap.get(key);

          if (!existing) {
            skillMap.set(key, {
              name: String(raw.name).slice(0, 80),
              score: Math.max(
                0,
                Math.min(100, Number(raw.score) || 0)
              ),
              confidence: raw.confidence || "medium",
              evidence: Array.isArray(raw.evidence)
                ? raw.evidence
                    .slice(0, 1)
                    .map((item) => String(item).slice(0, 120))
                : [],
            });
          } else {
            existing.score = Math.max(
              existing.score,
              Math.max(
                0,
                Math.min(100, Number(raw.score) || 0)
              )
            );

            existing.evidence = [
              ...new Set([
                ...existing.evidence,
                ...(Array.isArray(raw.evidence)
                  ? raw.evidence
                      .slice(0, 1)
                      .map((item) => String(item).slice(0, 120))
                  : []),
              ]),
            ].slice(0, 2);

            if (raw.confidence === "high") {
              existing.confidence = "high";
            }
          }
        }
      }

      const repositories = [
        ...new Set(
          evidence.map((item) => item.repo_full_name)
        ),
      ];

      const readinessScore = Math.round(
        evidence.reduce(
          (sum, item) =>
            sum + (Number(item.readiness_score) || 0),
          0
        ) / evidence.length
      );

      return [
        {
          studentId: student.id,
          name: student.full_name || "Student",
          headline: student.headline || "",
          institutionName: student.institutionName,
          repository: repositories.slice(0, 8).join(", "),
          summary: evidence
            .map(
              (item) =>
                `${item.repo_full_name}: ${item.summary}`
            )
            .join("\n")
            .slice(0, 1500),
          readinessScore,
          skills: [...skillMap.values()].slice(0, 15),
        },
      ];
    });

    if (!candidates.length) {
      return NextResponse.json({ matches: [] });
    }

    // 9. Run Gemini matching.
    const matches = await matchCandidatesToJob(
      {
        title: job.title,
        description: job.description,
        requiredSkills: job.required_skills || [],
      },
      candidates
    );

    // Never trust an AI-generated student ID unless it belongs
    // to the eligible candidate set supplied to Gemini.
    const candidateById = new Map(
      candidates.map((candidate) => [
        candidate.studentId,
        candidate,
      ])
    );

    const validMatches = matches.filter(
      (match) => candidateById.has(match.studentId)
    );

    const enriched = validMatches.map((match) => ({
      ...match,
      candidate: candidateById.get(match.studentId),
    }));

    // 10. Persist only validated match results.
    const rows = validMatches.map((match) => ({
      job_id: job.id,
      recruiter_id: user.id,
      student_id: match.studentId,
      match_score: match.fitScore,
      matched_skills: match.matchedSkills,
      skill_gaps: match.skillGaps,
      rationale: match.rationale,
      evidence_notes: match.evidenceNotes,
      created_at: new Date().toISOString(),
    }));

    if (rows.length) {
      const { error: saveError } = await admin
        .from("job_matches")
        .upsert(rows, {
          onConflict: "job_id,student_id",
        });

      if (saveError) {
        console.error(
          "Could not persist match results:",
          saveError.message
        );
      }
    }

    return NextResponse.json({ matches: enriched });
  } catch (error) {
    console.error("Candidate matching failed:", error);

    return NextResponse.json(
      { error: "AI matching failed. Please try again." },
      { status: 500 }
    );
  }
}
