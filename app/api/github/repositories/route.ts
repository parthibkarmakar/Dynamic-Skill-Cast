
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  getGithubConnection,
  getInstalledRepositories,
} from "@/lib/github";

export const runtime = "nodejs";

export async function GET() {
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
        { error: "Please verify your email first." },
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

    // 3. Retrieve GitHub connection
    const connection = await getGithubConnection(user.id);

    if (!connection?.installation_id) {
      return NextResponse.json({
        repositories: [],
        installed: false,
      });
    }

    // 4. Retrieve installed repositories
    const repos = await getInstalledRepositories(connection);

    // 5. Return only required repository information
    const repositories = (repos || []).map((repo: any) => ({
      id: repo.id,
      name: repo.name,
      full_name: repo.full_name,
      owner: repo.owner?.login || "",
      html_url: repo.html_url,
      private: Boolean(repo.private),
      language: repo.language,
      description: repo.description,
      updated_at: repo.updated_at,
      default_branch: repo.default_branch,
    }));

    return NextResponse.json({
      installed: true,
      repositories,
    });
  } catch (error) {
    console.error("GitHub repositories retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to load GitHub repositories. Please try again." },
      { status: 500 }
    );
  }
}
