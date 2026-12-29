
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getGithubConnection } from "@/lib/github";
import { requiredEnv } from "@/lib/env";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    // 1. Authenticate the user.
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.redirect(
        new URL("/login", request.url)
      );
    }

    // 2. Require verified email.
    if (!user.email_confirmed_at) {
      return NextResponse.redirect(
        new URL("/login?error=verify_email", request.url)
      );
    }

    // 3. Verify student profile.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, account_status, is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("GitHub installation start: Profile lookup failed.", {
        code: profileError?.code,
      });

      return NextResponse.redirect(
        new URL("/student/dashboard?github=profile_error", request.url)
      );
    }

    if (profile.is_suspended) {
      return NextResponse.redirect(
        new URL("/account-suspended", request.url)
      );
    }

    if (profile.role !== "student") {
      return NextResponse.redirect(
        new URL("/", request.url)
      );
    }

    if (profile.account_status !== "approved") {
      return NextResponse.redirect(
        new URL("/pending", request.url)
      );
    }

    // 4. Require GitHub OAuth authorization first.
    const connection = await getGithubConnection(user.id);

    if (!connection?.user_token_encrypted) {
      return NextResponse.redirect(
        new URL(
          "/student/dashboard?github=authorize_first",
          request.url
        )
      );
    }

    // 5. Generate installation state.
    const state = randomBytes(24).toString("hex");

    const installUrl = new URL(
      `https://github.com/apps/${requiredEnv(
        "GITHUB_APP_SLUG"
      )}/installations/new`
    );

    installUrl.searchParams.set("state", state);

    const response = NextResponse.redirect(installUrl);

    response.cookies.set("dsc_github_install_state", state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });

    return response;
  } catch (error) {
    console.error("GitHub installation start failed.", {
      message:
        error instanceof Error
          ? error.message
          : "Unknown installation error",
    });

    return NextResponse.redirect(
      new URL(
        "/student/dashboard?github=installation_error",
        request.url
      )
    );
  }
}
