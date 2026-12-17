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
    const s = await createSupabaseServerClient();
    const {
      data: { user },
    } = await s.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data: profile } = await s
      .from("profiles")
      .select("role,account_status,is_suspended")
      .eq("id", user.id)
      .single();
    if (
        profile?.role !== "student" ||
        profile.account_status !== "approved" ||
        profile.is_suspended
    )
      return NextResponse.json(
        { error: "Approved student access is required." },
        { status: 403 },
      );
    const body = await request.json();
    if (body.geminiConsent !== true)
      return NextResponse.json(
        {
          error:
            "Confirm that selected repository evidence may be sent to Gemini before starting an assessment.",
        },
        { status: 400 },
      );
    const repoId = Number(body.repositoryId);
    const fullName = String(body.fullName || "");
    if (
      !Number.isSafeInteger(repoId) ||
      !/^[-a-zA-Z0-9_.]+\/[-a-zA-Z0-9_.]+$/.test(fullName)
    )
      return NextResponse.json(
        { error: "Choose a valid repository." },
        { status: 400 },
      );
    const connection = await getGithubConnection(user.id);
    const selected = await getInstalledRepositories(connection);
    const repo = selected.find(
      (r: any) =>
        Number(r.id) === repoId &&
        r.full_name.toLowerCase() === fullName.toLowerCase(),
    );
    if (!repo)
      return NextResponse.json(
        {
          error:
            "This repository is not in the app's current selected-repository access list.",
        },
        { status: 403 },
      );
    const token = await getGithubInstallationToken(connection);
    const [languages, readme, tree, metadata] = await Promise.all([
      githubApi<any>(`/repos/${fullName}/languages`, token),
      fetch(`https://api.github.com/repos/${fullName}/readme`, {
        headers: {
          Accept: "application/vnd.github.raw",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
        cache: "no-store",
      }).then(async (r) =>
        r.ok ? (await r.text()).slice(0, 18000) : "README not found.",
      ),
      githubApi<any>(
        `/repos/${fullName}/git/trees/${encodeURIComponent(repo.default_branch || "main")}?recursive=1`,
        token,
      ),
      githubApi<any>(`/repos/${fullName}`, token),
    ]);
    const paths = (tree.tree || [])
      .filter(
        (x: any) =>
          x.type === "blob" &&
          CODE.test(x.path) &&
          !x.path.split("/").some((part: string) => IGNORE.has(part)),
      )
      .slice(0, 32);
    let total = 0;
    const sourceFiles = [];
    for (const entry of paths) {
      if (total > 85000) break;
      try {
        const content = await githubApi<any>(
          `/repos/${fullName}/contents/${entry.path.split("/").map(encodeURIComponent).join("/")}`,
          token,
        );
        if (content.encoding === "base64" && content.size < 18000) {
          const text = Buffer.from(content.content.replace(/\s/g, ""), "base64")
            .toString("utf8")
            .slice(0, 9000);
          sourceFiles.push({ path: entry.path, content: text });
          total += text.length;
        }
      } catch {}
    }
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
      topLevelFiles: (tree.tree || []).slice(0, 120).map((x: any) => x.path),
      sourceFiles,
    };
    const assessment = await assessRepository(evidence);
    const admin = createSupabaseAdminClient();
    const { data: analysis, error } = await admin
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
          gemini_consent_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        },
        { onConflict: "user_id,github_repo_id" },
      )
      .select("id,repo_full_name,readiness_score,summary,skills,created_at")
      .single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ analysis });
  } catch (e: any) {
    console.error("Repository analysis failed", e);
    return NextResponse.json(
      { error: e.message || "Repository analysis failed." },
      { status: 500 },
    );
  }
}
