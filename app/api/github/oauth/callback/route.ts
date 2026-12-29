
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

import { encryptSecret, githubApi } from "@/lib/crypto";
import { appUrl, requiredEnv } from "@/lib/env";

export const runtime = "nodejs";

type GitHubTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  error?: string;
  error_description?: string;
};

type GitHubUser = {
  id?: number;
  login?: string;
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const githubError = url.searchParams.get("error");

  const jar = await cookies();

  const savedState = jar.get("dsc_github_oauth_state")?.value;
  const verifier = jar.get("dsc_github_oauth_verifier")?.value;

  // Centralized redirect with OAuth cookie cleanup.
  const redirect = (path: string, status?: string) => {
    const destination = new URL(path, url.origin);

    if (status) {
      destination.searchParams.set("github", status);
    }

    const response = NextResponse.redirect(destination);

    response.cookies.delete("dsc_github_oauth_state");
    response.cookies.delete("dsc_github_oauth_verifier");

    return response;
  };

  try {
    // 1. Handle GitHub authorization errors.
    if (githubError) {
      console.error("DSC GitHub authorization was rejected.");

      return redirect("/student/dashboard", "oauth_error");
    }

    // 2. Validate OAuth state and PKCE verifier.
    if (
      !code ||
      !state ||
      !savedState ||
      state !== savedState ||
      !verifier
    ) {
      console.error("DSC GitHub OAuth state validation failed.");

      return redirect("/student/dashboard", "state_error");
    }

    // 3. Authenticate the Supabase user.
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      console.error("DSC GitHub OAuth: Supabase user unavailable.");

      return redirect("/login");
    }

    // 4. Require verified email.
    if (!user.email_confirmed_at) {
      return redirect("/login", "verify_email");
    }

    // 5. Verify student profile and account permissions.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("DSC GitHub OAuth: Profile lookup failed.", {
        code: profileError?.code,
      });

      return redirect("/student/dashboard", "profile_error");
    }

    if (profile.is_suspended) {
      console.error("DSC GitHub OAuth: Suspended account denied.");

      return redirect("/account-suspended");
    }

    if (profile.role !== "student") {
      return redirect("/student/dashboard", "student_access_required");
    }

    if (profile.account_status !== "approved") {
      return redirect("/pending");
    }

    // 6. Exchange authorization code for GitHub access token.
    const callbackUrl =
      `${appUrl(request.url)}/api/github/oauth/callback`;

    const tokenResponse = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: requiredEnv("GITHUB_CLIENT_ID"),
          client_secret: requiredEnv("GITHUB_CLIENT_SECRET"),
          code,
          redirect_uri: callbackUrl,
          code_verifier: verifier,
        }),
        cache: "no-store",
      }
    );

    const tokenPayload =
      (await tokenResponse.json()) as GitHubTokenResponse;

    if (!tokenResponse.ok || !tokenPayload.access_token) {
      console.error("DSC GitHub OAuth token exchange failed.", {
        status: tokenResponse.status,
        error: tokenPayload.error,
      });

      return redirect("/student/dashboard", "oauth_error");
    }

    const accessToken = tokenPayload.access_token;

    // 7. Retrieve the authenticated GitHub identity.
    const githubUser = await githubApi<GitHubUser>(
      "/user",
      accessToken
    );

    if (
      !githubUser ||
      !githubUser.id ||
      !githubUser.login
    ) {
      console.error("DSC GitHub OAuth: Invalid GitHub user response.");

      return redirect("/student/dashboard", "github_user_error");
    }

    // 8. Encrypt credentials before database storage.
    const now = Date.now();

    const admin = createSupabaseAdminClient();

    const { error: saveError } = await admin
      .from("github_connections")
      .upsert(
        {
          user_id: user.id,

          github_user_login: githubUser.login,
          github_user_id: githubUser.id,

          user_token_encrypted: encryptSecret(accessToken),

          user_refresh_token_encrypted:
            tokenPayload.refresh_token
              ? encryptSecret(tokenPayload.refresh_token)
              : null,

          user_token_expires_at:
            tokenPayload.expires_in
              ? new Date(
                  now + Number(tokenPayload.expires_in) * 1000
                ).toISOString()
              : null,

          refresh_token_expires_at:
            tokenPayload.refresh_token_expires_in
              ? new Date(
                  now +
                    Number(tokenPayload.refresh_token_expires_in) *
                      1000
                ).toISOString()
              : null,

          installation_id: null,
          installation_account_login: null,

          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id",
        }
      );

    if (saveError) {
      console.error("DSC GitHub connection database save failed.", {
        code: saveError.code,
        message: saveError.message,
      });

      return redirect("/student/dashboard", "save_error");
    }

    // 9. Successful GitHub authorization.
    console.info("DSC GitHub OAuth completed successfully.", {
      githubLogin: githubUser.login,
      userId: user.id,
    });

    return redirect("/student/dashboard", "authorized");
  } catch (error) {
    // Never log access tokens, authorization codes or secrets.
    console.error("DSC GitHub OAuth callback exception.", {
      message:
        error instanceof Error
          ? error.message
          : "Unknown OAuth callback error",
    });

    return redirect("/student/dashboard", "oauth_error");
  }
}
