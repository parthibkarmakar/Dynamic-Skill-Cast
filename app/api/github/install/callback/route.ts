
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

import {
  getGithubConnection,
  getGithubUserToken,
} from "@/lib/github";

import {
  createGitHubAppJwt,
  githubApi,
} from "@/lib/crypto";

import { requiredEnv } from "@/lib/env";

export const runtime = "nodejs";

type GitHubInstallation = {
  id: number;
  account?: {
    login?: string;
  };
};

type GitHubInstallationsResponse = {
  installations?: GitHubInstallation[];
};

type GitHubAppInstallation = {
  app_id?: number;
  account?: {
    login?: string;
  };
};

export async function GET(request: Request) {
  const url = new URL(request.url);

  const installationId = Number(
    url.searchParams.get("installation_id")
  );

  const state = url.searchParams.get("state");
  const setupAction = url.searchParams.get("setup_action");

  const jar = await cookies();
  const savedState = jar.get("dsc_github_install_state")?.value;

  // Centralized redirect and installation-state cookie cleanup.
  const redirect = (path: string, status?: string) => {
    const destination = new URL(path, url.origin);

    if (status) {
      destination.searchParams.set("github", status);
    }

    const response = NextResponse.redirect(destination);

    response.cookies.delete("dsc_github_install_state");

    return response;
  };

  try {
    // 1. Validate installation ID and OAuth state.
    if (
      !Number.isSafeInteger(installationId) ||
      installationId <= 0 ||
      !state ||
      !savedState ||
      state !== savedState
    ) {
      console.error(
        "GitHub installation callback: State validation failed."
      );

      return redirect(
        "/student/dashboard",
        "installation_state_error"
      );
    }

    // 2. Authenticate the Supabase user.
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return redirect("/login");
    }

    // 3. Require verified email.
    if (!user.email_confirmed_at) {
      return redirect("/login", "verify_email");
    }

    // 4. Verify student profile and account permissions.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error(
        "GitHub installation callback: Profile lookup failed.",
        { code: profileError?.code }
      );

      return redirect(
        "/student/dashboard",
        "profile_error"
      );
    }

    if (profile.is_suspended) {
      return redirect("/account-suspended");
    }

    if (profile.role !== "student") {
      return redirect(
        "/student/dashboard",
        "student_access_required"
      );
    }

    if (profile.account_status !== "approved") {
      return redirect("/pending");
    }

    // 5. Ensure GitHub OAuth authorization already exists.
    const connection = await getGithubConnection(user.id);

    if (!connection?.user_token_encrypted) {
      return redirect(
        "/student/dashboard",
        "authorize_first"
      );
    }

    // 6. Verify that the installation belongs to the
    // authenticated GitHub user.
    const userToken = await getGithubUserToken(connection);

    const installations =
      await githubApi<GitHubInstallationsResponse>(
        "/user/installations?per_page=100",
        userToken
      );

    const ownedInstallation =
      installations.installations?.find(
        (installation) =>
          Number(installation.id) === installationId
      );

    if (!ownedInstallation) {
      console.error(
        "GitHub installation callback: Installation ownership verification failed.",
        { installationId, userId: user.id }
      );

      return redirect(
        "/student/dashboard",
        "installation_error"
      );
    }

    // 7. Verify that the installation belongs to the
    // configured Dynamic Skill-Cast GitHub App.
    const appInfo =
      await githubApi<GitHubAppInstallation>(
        `/app/installations/${installationId}`,
        createGitHubAppJwt()
      );

    if (
      Number(appInfo.app_id) !==
      Number(requiredEnv("GITHUB_APP_ID"))
    ) {
      console.error(
        "GitHub installation callback: App ID verification failed.",
        { installationId }
      );

      return redirect(
        "/student/dashboard",
        "installation_error"
      );
    }

    // 8. Save the verified installation against this user.
    const admin = createSupabaseAdminClient();

    const { error: updateError } = await admin
      .from("github_connections")
      .update({
        installation_id: installationId,

        installation_account_login:
          appInfo.account?.login ||
          ownedInstallation.account?.login ||
          null,

        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id);

    if (updateError) {
      console.error(
        "GitHub installation callback: Database update failed.",
        {
          code: updateError.code,
          message: updateError.message,
        }
      );

      return redirect(
        "/student/dashboard",
        "installation_error"
      );
    }

    // 9. Installation successfully connected.
    console.info(
      "GitHub App installation connected successfully.",
      {
        installationId,
        userId: user.id,
        setupAction,
      }
    );

    return redirect(
      "/student/dashboard",
      setupAction === "update" ? "updated" : "connected"
    );
  } catch (error) {
    console.error(
      "GitHub installation callback failed.",
      {
        message:
          error instanceof Error
            ? error.message
            : "Unknown installation callback error",
      }
    );

    return redirect(
      "/student/dashboard",
      "installation_error"
    );
  }
}
