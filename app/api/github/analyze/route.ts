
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

const MAX_README_BYTES = 18000;
const MAX_SOURCE_TOTAL = 85000;
const MAX_SOURCE_FILE_BYTES = 18000;
const MAX_SOURCE_FILES = 32;

type RepositoryTreeEntry = {
  type?: string;
  path?: string;
};

type GithubContent = {
  encoding?: string;
  content?: string;
  size?: number;
};

async function readLimitedText(
  response: Response,
  maxBytes: number
): Promise<string> {
  if (!response.body) return "";

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let total = 0;
  let output = "";

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();

      if (done) break;

      const remaining = maxBytes - total;
      const chunk = value.subarray(0, remaining);

      total += chunk.byteLength;
      output += decoder.decode(chunk, { stream: true });

      if (chunk.byteLength < value.byteLength) {
        await reader.cancel();
        break;
      }
    }

    output += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  return output;
}

function isValidRepositoryBody(
  value: unknown
): value is {
  geminiConsent: boolean;
  repositoryId: number | string;
  fullName: string;
} {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const body = value as Record<string, unknown>;

  return (
    body.geminiConsent === true &&
    (typeof body.repositoryId === "number" ||
      typeof body.repositoryId === "string") &&
    typeof body.fullName === "string"
  );
}

export async function POST(request: Request) {
  try {
    // 1. Authenticate the student.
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

    // 2. Require verified email.
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        {
          error:
            "Please verify your email before analysing repositories.",
        },
        { status: 403 }
      );
    }

    // 3. Verify student account status.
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

    // 4. Validate the request body.
    let rawBody: unknown;

    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (!isValidRepositoryBody(rawBody)) {
      return NextResponse.json(
        {
          error:
            "Confirm Gemini consent and provide a valid repository selection.",
        },
        { status: 400 }
      );
    }

    const repoId = Number(rawBody.repositoryId);
    const requestedFullName = rawBody.fullName.trim();

    if (
      !Number.isSafeInteger(repoId) ||
      repoId <= 0 ||
      requestedFullName.length > 200 ||
      !/^[-a-zA-Z0-9_.]+\/[-a-zA-Z0-9_.]+$/.test(
        requestedFullName
      )
    ) {
      return NextResponse.json(
        { error: "Choose a valid repository." },
        { status: 400 }
      );
    }

    // 5. Retrieve this student's GitHub connection.
    const connection = await getGithubConnection(user.id);

    if (!connection?.installation_id) {
      return NextResponse.json(
        {
          error:
            "Connect your GitHub App before analysing repositories.",
        },
        { status: 403 }
      );
    }

    // 6. Verify repository against the current installation.
    const installedRepositories =
      await getInstalledRepositories(connection);

    const repo = installedRepositories.find(
      (item: any) =>
        Number(item.id) === repoId &&
        typeof item.full_name === "string" &&
        item.full_name.toLowerCase() ===
          requestedFullName.toLowerCase()
    );

    if (!repo || typeof repo.full_name !== "string") {
      return NextResponse.json(
        {
          error:
            "This repository is not in the app's current selected-repository access list.",
        },
        { status: 403 }
      );
    }

    // Always use GitHub's verified canonical repository name.
    const fullName = repo.full_name;

    // 7. Obtain the installation access token.
    const token = await getGithubInstallationToken(connection);

    // 8. Collect repository metadata and evidence.
    const [languages, readmeResponse, tree, metadata] =
      await Promise.all([
        githubApi<Record<string, number>>(
          `/repos/${fullName}/languages`,
          token
        ),

        fetch(
          `https://api.github.com/repos/${fullName}/readme`,
          {
            headers: {
              Accept: "application/vnd.github.raw",
              Authorization: `Bearer ${token}`,
              "X-GitHub-Api-Version": "2022-11-28",
            },
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
          }
        ),

        githubApi<{
          tree?: RepositoryTreeEntry[];
          truncated?: boolean;
        }>(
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

    // 9. Read only a bounded amount of README content.
    let readme = "README not found.";

    if (readmeResponse.ok) {
      readme = await readLimitedText(
        readmeResponse,
        MAX_README_BYTES
      );
    } else if (
      readmeResponse.status !== 404
    ) {
      throw new Error(
        `GitHub README request failed (${readmeResponse.status}).`
      );
    }

    // 10. Select relevant source files.
    const treeEntries = Array.isArray(tree.tree)
      ? tree.tree
      : [];

    const paths = treeEntries
      .filter(
        (item) =>
          item.type === "blob" &&
          typeof item.path === "string" &&
          item.path.length <= 500 &&
          CODE.test(item.path) &&
          !item.path
            .split("/")
            .some((part) => IGNORE.has(part))
      )
      .slice(0, MAX_SOURCE_FILES);

    let total = 0;

    const sourceFiles: {
      path: string;
      content: string;
    }[] = [];

    // 11. Collect source files within strict size limits.
    for (const entry of paths) {
      if (
        typeof entry.path !== "string" ||
        total >= MAX_SOURCE_TOTAL
      ) {
        break;
      }

      try {
        const encodedPath = entry.path
          .split("/")
          .map(encodeURIComponent)
          .join("/");

        const content = await githubApi<GithubContent>(
          `/repos/${fullName}/contents/${encodedPath}`,
          token
        );

        if (
          content.encoding !== "base64" ||
          typeof content.content !== "string" ||
          typeof content.size !== "number" ||
          !Number.isFinite(content.size) ||
          content.size < 0 ||
          content.size > MAX_SOURCE_FILE_BYTES
        ) {
          continue;
        }

        const remaining = MAX_SOURCE_TOTAL - total;

        const source = Buffer.from(
          content.content.replace(/\s/g, ""),
          "base64"
        )
          .toString("utf8")
          .slice(0, remaining);

        if (!source) continue;

        sourceFiles.push({
          path: entry.path,
          content: source,
        });

        total += Buffer.byteLength(source, "utf8");
      } catch {
        console.warn(
          "Could not read repository source file:",
          entry.path
        );
      }
    }

    // 12. Build bounded assessment evidence.
    const evidence = {
      repository: {
        fullName: metadata.full_name,
        description:
          typeof metadata.description === "string"
            ? metadata.description.slice(0, 1000)
            : null,
        primaryLanguage: metadata.language,
        topics: Array.isArray(metadata.topics)
          ? metadata.topics.slice(0, 30)
          : [],
        stars: metadata.stargazers_count,
        forks: metadata.forks_count,
        createdAt: metadata.created_at,
        updatedAt: metadata.updated_at,
        visibility: metadata.visibility,
      },

      languages,

      readme,

      topLevelFiles: treeEntries
        .slice(0, 120)
        .map((item) => item.path)
        .filter(
          (path): path is string =>
            typeof path === "string"
        ),

      sourceFiles,
    };

    // 13. Run Gemini assessment.
    const assessment = await assessRepository(evidence);

    // 14. Save assessment for the authenticated student.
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
              languageCount: Object.keys(
                languages || {}
              ).length,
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
      {
        error:
          "Repository analysis failed. Please try again.",
      },
      { status: 500 }
    );
  }
}
