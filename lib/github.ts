import { createSupabaseAdminClient } from "@/lib/supabase-server";
import { createInstallationToken, decryptSecret, encryptSecret, githubApi } from "@/lib/crypto";
import { requiredEnv } from "@/lib/env";

export async function getGithubConnection(userId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("github_connections").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getGithubUserToken(connection: any) {
  if (!connection?.user_token_encrypted) throw new Error("Authorize your GitHub account first.");
  const expiresAt = connection.user_token_expires_at ? new Date(connection.user_token_expires_at).getTime() : null;
  if (!expiresAt || expiresAt > Date.now() + 5 * 60 * 1000) return decryptSecret(connection.user_token_encrypted);
  if (!connection.user_refresh_token_encrypted) throw new Error("Your GitHub authorization expired. Please authorize GitHub again.");
  const admin = createSupabaseAdminClient();
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: requiredEnv("GITHUB_CLIENT_ID"), client_secret: requiredEnv("GITHUB_CLIENT_SECRET"), grant_type: "refresh_token", refresh_token: decryptSecret(connection.user_refresh_token_encrypted) }),
    cache: "no-store",
  });
  const payload = await response.json();
  if (!response.ok || !payload.access_token) throw new Error("GitHub authorization expired. Reconnect GitHub and try again.");
  const now = Date.now();
  const updates = {
    user_token_encrypted: encryptSecret(String(payload.access_token)),
    user_refresh_token_encrypted: payload.refresh_token ? encryptSecret(String(payload.refresh_token)) : connection.user_refresh_token_encrypted,
    user_token_expires_at: payload.expires_in ? new Date(now + Number(payload.expires_in) * 1000).toISOString() : null,
    refresh_token_expires_at: payload.refresh_token_expires_in ? new Date(now + Number(payload.refresh_token_expires_in) * 1000).toISOString() : connection.refresh_token_expires_at,
    updated_at: new Date().toISOString(),
  };
  const { error } = await admin.from("github_connections").update(updates).eq("user_id", connection.user_id);
  if (error) throw new Error(error.message);
  return String(payload.access_token);
}

export async function getGithubInstallationToken(connection: any) {
  if (!connection?.installation_id) throw new Error("Install Dynamic Skill-Cast on your GitHub account first.");
  return createInstallationToken(Number(connection.installation_id));
}

export async function getInstalledRepositories(connection: any) {
  const token = await getGithubInstallationToken(connection);
  const repositories: any[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const payload = await githubApi<{ repositories: any[]; total_count: number }>(`/installation/repositories?per_page=100&page=${page}`, token);
    repositories.push(...(payload.repositories || []));
    if (repositories.length >= (payload.total_count || 0) || (payload.repositories || []).length < 100) break;
  }
  return repositories;
}
