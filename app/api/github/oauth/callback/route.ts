
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

import { encryptSecret, githubApi } from "@/lib/crypto";
import { appUrl, requiredEnv } from "@/lib/env";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const githubError = url.searchParams.get("error");
  const githubErrorDescription =
    url.searchParams.get("error_description");

  const jar = await cookies();

  const savedState = jar.get("dsc_github_oauth_state")?.value;
  const verifier = jar.get("dsc_github_oauth_verifier")?.value;

  // Centralized redirect and OAuth cookie cleanup
  const redirect = (status: string) => {
    const destination = new URL("/student/dashboard", url.origin);

    destination.searchParams.set("github", status);

    const response = NextResponse.redirect(destination);

    response.cookies.delete("dsc_github_oauth_state");
    response.cookies.delete("dsc_github_oauth_verifier");

    return response;
  };

  try {
    // 1. Handle GitHub authorization errors
    if (githubError) {
      console.error("DSC GitHub authorization rejected:", {
        error: githubError,
        description: githubErrorDescription,
      });

      return redirect("oauth_error");
    }

    // 2. Validate OAuth callback parameters
    if (!code || !state || !savedState || state !== savedState || !verifier) {
      console.error("DSC GitHub OAuth state validation failed.");

      return redirect("state_error");
    }

    // 3. Verify authenticated Supabase user
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      console.error("DSC GitHub OAuth: Supabase user unavailable.");

      return NextResponse.redirect(
        new URL("/login", url.origin)
      );
    }

    // 4. Verify Student account permissions
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, account_status, is_suspended")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      console.error("DSC GitHub OAuth: Student profile lookup failed:", {
        code: profileError?.code,
      });

      return redirect("profile_error");
    }
    if (profile.is_suspended) {
      console.error("DSC GitHub OAuth: Suspended account denied.");

      const response = NextResponse.redirect(
        new URL("/account-suspended", url.origin)
      );

      response.cookies.delete("dsc_github_oauth_state");
      response.cookies.delete("dsc_github_oauth_verifier");

      return response;
    }

    if (
      profile.role !== "student" ||
      profile.account_status !== "approved"
    ) {
      console.error("DSC GitHub OAuth: Student access denied.");

      return redirect("student_access_required");
    }

    // 5. Exchange authorization code for GitHub access token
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

    const tokenPayload = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenPayload.access_token) {
      console.error("DSC GitHub OAuth token exchange failed:", {
        status: tokenResponse.status,
        error: tokenPayload.error,
        error_description: tokenPayload.error_description,
      });

      return redirect("oauth_error");
    }

    const accessToken = String(tokenPayload.access_token);

    // 6. Retrieve authenticated GitHub identity
    const githubUser = await githubApi<any>(
      "/user",
      accessToken
    );

    if (!githubUser?.id || !githubUser?.login) {
      console.error("DSC GitHub OAuth: Invalid GitHub user response.");

      return redirect("github_user_error");
    }

    // 7. Encrypt credentials before database storage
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
              ? encryptSecret(String(tokenPayload.refresh_token))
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
      console.error("DSC GitHub connection database save failed:", {
        code: saveError.code,
        message: saveError.message,
      });

      return redirect("save_error");
    }

    // 8. Successful GitHub authorization
    console.info("DSC GitHub OAuth completed successfully:", {
      githubLogin: githubUser.login,
      userId: user.id,
    });

    return redirect("authorized");

  } catch (error) {
    // Do not log access tokens, authorization codes or secrets.
    console.error("DSC GitHub OAuth callback exception:", {
      message:
        error instanceof Error
          ? error.message
          : "Unknown OAuth callback error",
    });

    return redirect("oauth_error");
  }
}
