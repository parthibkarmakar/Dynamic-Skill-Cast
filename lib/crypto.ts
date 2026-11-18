import { createCipheriv, createDecipheriv, randomBytes, sign, constants } from "node:crypto";
import { requiredEnv } from "@/lib/env";

function encryptionKey() {
  const raw = requiredEnv("GITHUB_TOKEN_ENCRYPTION_KEY");
  const key = Buffer.from(raw, "hex");
  if (key.length !== 32) throw new Error("GITHUB_TOKEN_ENCRYPTION_KEY must be a 32-byte hex string (64 characters).");
  return key;
}

export function encryptSecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptSecret(payload: string) {
  const [ivText, tagText, encryptedText] = payload.split(".");
  if (!ivText || !tagText || !encryptedText) throw new Error("Stored GitHub token is malformed.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedText, "base64url")), decipher.final()]).toString("utf8");
}

function privateKey() {
  const encoded = requiredEnv("GITHUB_APP_PRIVATE_KEY_BASE64");
  const key = Buffer.from(encoded, "base64").toString("utf8");
  if (!key.includes("BEGIN RSA PRIVATE KEY") && !key.includes("BEGIN PRIVATE KEY")) throw new Error("GitHub private key could not be decoded. Check GITHUB_APP_PRIVATE_KEY_BASE64.");
  return key;
}

export function createGitHubAppJwt() {
  const appId = requiredEnv("GITHUB_APP_ID");
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ iat: now - 60, exp: now + 8 * 60, iss: appId })).toString("base64url");
  const content = `${header}.${payload}`;
  const signature = sign("RSA-SHA256", Buffer.from(content), { key: privateKey(), padding: constants.RSA_PKCS1_PADDING }).toString("base64url");
  return `${content}.${signature}`;
}

export async function createInstallationToken(installationId: number) {
  const jwt = createGitHubAppJwt();
  const response = await fetch(`https://api.github.com/app/installations/${installationId}/access_tokens`, {
    method: "POST",
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${jwt}`, "X-GitHub-Api-Version": "2022-11-28" },
    cache: "no-store",
  });
  const payload = await response.json();
  if (!response.ok || !payload.token) throw new Error(payload.message || `GitHub installation token request failed (${response.status}).`);
  return String(payload.token);
}

export async function githubApi<T = any>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Dynamic-Skill-Cast",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || `GitHub API request failed (${response.status}).`);
  return payload as T;
}
