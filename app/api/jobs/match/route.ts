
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
    const session = await createSupabaseServerClient();

    const {
      data: { user },
    } = await session.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    const { data: profile } = await session
      .from("profiles")
      .select("role,account_status,is_suspended")
      .eq("id", user.id)
      .single();

    if (
      profile?.role !== "recruiter" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved recruiter access is required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const jobId = String(body.jobId || "");

    if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
      return NextResponse.json(
        { error: "Choose a valid job opening." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    const { data: job, error: jobError } = await admin
      .from("jobs")
      .select("id,title,description,required_skills")
      .eq("id", jobId)
      .eq("recruiter_id", user.id)
      .single();

    if (jobError || !job) {
      return NextResponse.json(
        { error: "Job opening not found." },
        { status: 404 }
      );
    }

    // Only approved, public and non-suspended students are considered.
    const { data: profiles, error: profileError } = await admin
      .from("profiles")
      .select("id,full_name,headline")
      .eq("role", "student")
      .eq("account_status", "approved")
      .eq("is_profile_public", true)
      .eq("is_suspended", false)
      .limit(40);

    if (profileError) throw profileError;

    const studentIds = (profiles || []).map(
      (student) => student.id
    );

    if (!studentIds.length) {
      return NextResponse.json({ matches: [] });
    }

    // Check institution membership and TPO shortlist approval.
    const { data: memberships, error: membershipError } =
      await admin
        .from("institution_members")
        .select(
          "student_id,is_shortlisted,institutions(name)"
        )
        .in("student_id", studentIds);

    if (membershipError) throw membershipError;

    const membershipByStudent = new Map(
      (memberships || []).map((membership: any) => [
        membership.student_id,
        membership,
      ])
    );

    // Independent students remain eligible.
    // Institution members must be shortlisted by their TPO.
    const eligibleProfiles = (profiles || []).flatMap(
      (student) => {
        const membership: any = membershipByStudent.get(
          student.id
        );

        if (membership && !membership.is_shortlisted) {
          return [];
        }

        let institutionName = "Independent / Not affiliated";

        if (membership) {
          const institutionRelation = membership.institutions;

          institutionName = Array.isArray(institutionRelation)
            ? institutionRelation[0]?.name ||
              "Institution"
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

    // Combine evidence across each student's recent analysed
    // repositories instead of using only one project.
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

    const matches = await matchCandidatesToJob(
      {
        title: job.title,
        description: job.description,
        requiredSkills: job.required_skills || [],
      },
      candidates
    );

    const candidateById = new Map(
      candidates.map((candidate) => [
        candidate.studentId,
        candidate,
      ])
    );

    const enriched = matches.map((match) => ({
      ...match,
      candidate: candidateById.get(match.studentId),
    }));

    const rows = matches.map((match) => ({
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
      const { error } = await admin
        .from("job_matches")
        .upsert(rows, {
          onConflict: "job_id,student_id",
        });

      if (error) {
        console.error(
          "Could not persist match results",
          error.message
        );
      }
    }

    return NextResponse.json({ matches: enriched });
  } catch (error: any) {
    console.error("Candidate matching failed", error);

    return NextResponse.json(
      {
        error: error.message || "AI matching failed.",
      },
      { status: 500 }
    );
  }
}
