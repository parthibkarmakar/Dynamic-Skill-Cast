
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import {
  getGithubConnection,
  getInstalledRepositories,
  getGithubInstallationToken,
} from "@/lib/github";
import { githubApi } from "@/lib/crypto";
import { assessRepository } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

const IGNORE = new Set([
  "node_modules",
  "vendor",
  ".git",
  ".next",
  "dist",
  "build",
  "coverage",
  ".venv",
  "venv",
]);

const CODE =
  /\.(ts|tsx|js|jsx|py|java|kt|go|rs|cs|cpp|c|h|php|rb|swift|sql|html|css|scss|vue|svelte)$/i;

export async function POST(request: Request) {
  try {
    // 1. Authenticate student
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
        { error: "Please verify your email before analysing repositories." },
        { status: 403 }
      );
    }

    // 2. Verify student account
    const { data: profile, error: profileError } =
      await session
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "student" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved student access is required." },
        { status: 403 }
      );
    }

    // 3. Validate request body
    let body: {
      geminiConsent?: unknown;
      repositoryId?: unknown;
      fullName?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (body.geminiConsent !== true) {
      return NextResponse.json(
        {
          error:
            "Confirm that selected repository evidence may be sent to Gemini before starting an assessment.",
        },
        { status: 400 }
      );
    }

    const repoId = Number(body.repositoryId);

    const fullName =
      typeof body.fullName === "string"
        ? body.fullName.trim()
        : "";

    if (
      !Number.isSafeInteger(repoId) ||
      repoId <= 0 ||
      !/^[-a-zA-Z0-9_.]+\/[-a-zA-Z0-9_.]+$/.test(fullName)
    ) {
      return NextResponse.json(
        { error: "Choose a valid repository." },
        { status: 400 }
      );
    }

    // 4. Verify repository belongs to the student's
    // currently installed repository access list.
    const connection = await getGithubConnection(user.id);

    if (!connection?.installation_id) {
      return NextResponse.json(
        { error: "Connect your GitHub App before analysing repositories." },
        { status: 403 }
      );
    }

    const selected = await getInstalledRepositories(connection);

    const repo = selected.find(
      (item: any) =>
        Number(item.id) === repoId &&
        item.full_name?.toLowerCase() === fullName.toLowerCase()
    );

    if (!repo) {
      return NextResponse.json(
        {
          error:
            "This repository is not in the app's current selected-repository access list.",
        },
        { status: 403 }
      );
    }

    // 5. Obtain installation access token
    const token = await getGithubInstallationToken(connection);

    // 6. Collect repository evidence
    const [languages, readme, tree, metadata] =
      await Promise.all([
        githubApi<any>(
          `/repos/${fullName}/languages`,
          token
        ),

        fetch(`https://api.github.com/repos/${fullName}/readme`, {
          headers: {
            Accept: "application/vnd.github.raw",
            Authorization: `Bearer ${token}`,
            "X-GitHub-Api-Version": "2022-11-28",
          },
          cache: "no-store",
        }).then(async (response) =>
          response.ok
            ? (await response.text()).slice(0, 18000)
            : "README not found."
        ),

        githubApi<any>(
          `/repos/${fullName}/git/trees/${encodeURIComponent(
            repo.default_branch || "main"
          )}?recursive=1`,
          token
        ),

        githubApi<any>(
          `/repos/${fullName}`,
          token
        ),
      ]);

    // 7. Select relevant source files
    const paths = (tree.tree || [])
      .filter(
        (item: any) =>
          item.type === "blob" &&
          CODE.test(item.path) &&
          !item.path
            .split("/")
            .some((part: string) => IGNORE.has(part))
      )
      .slice(0, 32);

    let total = 0;

    const sourceFiles: {
      path: string;
      content: string;
    }[] = [];

    for (const entry of paths) {
      if (total > 85000) break;

      try {
        const content = await githubApi<any>(
          `/repos/${fullName}/contents/${entry.path
            .split("/")
            .map(encodeURIComponent)
            .join("/")}`,
          token
        );

        if (
          content.encoding === "base64" &&
          content.size < 18000
        ) {
          const source = Buffer.from(
            content.content.replace(/\s/g, ""),
            "base64"
          )
            .toString("utf8")
            .slice(0, 9000);

          sourceFiles.push({
            path: entry.path,
            content: source,
          });

          total += source.length;
        }
      } catch {
        console.warn(
          "Could not read repository source file:",
          entry.path
        );
      }
    }

    // 8. Build assessment evidence
    const evidence = {
      repository: {
        fullName: metadata.full_name,
        description: metadata.description,
        primaryLanguage: metadata.language,
        topics: metadata.topics || [],
        stars: metadata.stargazers_count,
        forks: metadata.forks_count,
        createdAt: metadata.created_at,
        updatedAt: metadata.updated_at,
        visibility: metadata.visibility,
      },
      languages,
      readme,
      topLevelFiles: (tree.tree || [])
        .slice(0, 120)
        .map((item: any) => item.path),
      sourceFiles,
    };

    // 9. Run Gemini assessment
    const assessment = await assessRepository(evidence);

    // 10. Save assessment for the authenticated student
    const admin = createSupabaseAdminClient();

    const now = new Date().toISOString();

    const { data: analysis, error: saveError } =
      await admin
        .from("repository_analyses")
        .upsert(
          {
            user_id: user.id,
            github_repo_id: repoId,
            repo_full_name: fullName,
            repo_url: repo.html_url,
            repository_private: Boolean(repo.private),
            primary_language: repo.language,
            summary: assessment.summary,
            readiness_score: assessment.readinessScore,
            skills: assessment.technicalSkills,
            analysis: assessment,
            evidence_summary: {
              fileCount: sourceFiles.length,
              languageCount: Object.keys(languages || {}).length,
            },
            gemini_consent_at: now,
            created_at: now,
          },
          {
            onConflict: "user_id,github_repo_id",
          }
        )
        .select(
          "id,repo_full_name,readiness_score,summary,skills,created_at"
        )
        .single();

    if (saveError) throw saveError;

    return NextResponse.json({ analysis });
  } catch (error) {
    console.error("Repository analysis failed:", error);

    return NextResponse.json(
      { error: "Repository analysis failed. Please try again." },
      { status: 500 }
    );
  }
}
