import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getGithubConnection, getGithubUserToken } from "@/lib/github";
import { createGitHubAppJwt, githubApi } from "@/lib/crypto";
import { requiredEnv } from "@/lib/env";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const installationId = Number(url.searchParams.get("installation_id"));
  const state = url.searchParams.get("state");
  const setupAction = url.searchParams.get("setup_action");
  const jar = await cookies();
  const saved = jar.get("dsc_github_install_state")?.value;
  const go = (code: string) => {
    const u = new URL("/student/dashboard", url.origin);
    u.searchParams.set("github", code);
    const r = NextResponse.redirect(u);
    r.cookies.delete("dsc_github_install_state");
    return r;
  };
  if (
    !installationId ||
    !Number.isSafeInteger(installationId) ||
    !state ||
    !saved ||
    state !== saved
  )
    return go("installation_state_error");
  const s = await createSupabaseServerClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", url.origin));
  const { data: profile } = await s
    .from("profiles")
    .select("role,account_status,is_suspended")
    .eq("id", user.id)
    .single();
  if (profile?.is_suspended) {
    const response = NextResponse.redirect(
        new URL("/account-suspended", url.origin),
    );
    response.cookies.delete("dsc_github_install_state");
    return response;
  }
  if (profile?.role !== "student" || profile.account_status !== "approved")
    return go("student_access_required");
  const connection = await getGithubConnection(user.id);
  if (!connection?.user_token_encrypted) return go("authorize_first");
  try {
    const userToken = await getGithubUserToken(connection);
    const installations = await githubApi<any>(
      "/user/installations?per_page=100",
      userToken,
    );
    const owned = (installations.installations || []).find(
      (x: any) => Number(x.id) === installationId,
    );
    if (!owned)
      throw new Error(
        "The installation could not be verified for the authorized GitHub user.",
      );
    const appInfo = await githubApi<any>(
      `/app/installations/${installationId}`,
      createGitHubAppJwt(),
    );
    if (Number(appInfo.app_id) !== Number(requiredEnv("GITHUB_APP_ID")))
      throw new Error(
        "The installation does not belong to this Dynamic Skill-Cast app.",
      );
    const admin = createSupabaseAdminClient();
    const { error } = await admin
      .from("github_connections")
      .update({
        installation_id: installationId,
        installation_account_login:
          appInfo.account?.login || owned.account?.login || null,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id);
    if (error) throw new Error(error.message);
    return go(setupAction === "update" ? "updated" : "connected");
  } catch (e: any) {
    console.error("GitHub installation verification failed", e);
    return go("installation_error");
  }
}
