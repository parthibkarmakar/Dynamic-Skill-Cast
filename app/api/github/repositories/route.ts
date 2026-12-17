import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getGithubConnection, getInstalledRepositories } from "@/lib/github";
export const runtime = "nodejs";
export async function GET() {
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
    const connection = await getGithubConnection(user.id);
    if (!connection?.installation_id)
      return NextResponse.json({ repositories: [], installed: false });
    const repos = await getInstalledRepositories(connection);
    return NextResponse.json({
      installed: true,
      repositories: repos.map((r: any) => ({
        id: r.id,
        name: r.name,
        full_name: r.full_name,
        owner: r.owner?.login,
        html_url: r.html_url,
        private: Boolean(r.private),
        language: r.language,
        description: r.description,
        updated_at: r.updated_at,
        default_branch: r.default_branch,
      })),
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Unable to load repositories." },
      { status: 500 },
    );
  }
}
