
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { appUrl, requiredEnv } from "@/lib/env";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    // 1. Authenticate student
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

    // 2. Require verified email
    if (!user.email_confirmed_at) {
      return NextResponse.redirect(
        new URL("/login?error=verify_email", request.url)
      );
    }

    // 3. Verify student profile
    const { data: profile, error: profileError } =
      await supabase
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError || !profile) {
      return NextResponse.redirect(
        new URL("/login?error=profile", request.url)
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

    // 4. Generate OAuth state and PKCE verifier
    const state = randomBytes(24).toString("hex");
    const verifier = randomBytes(32).toString("base64url");

    const challenge = createHash("sha256")
      .update(verifier)
      .digest("base64url");

    // 5. Build GitHub authorization URL
    const githubUrl = new URL(
      "https://github.com/login/oauth/authorize"
    );

    githubUrl.searchParams.set(
      "client_id",
      requiredEnv("GITHUB_CLIENT_ID")
    );

    githubUrl.searchParams.set(
      "redirect_uri",
      `${appUrl(request.url)}/api/github/oauth/callback`
    );

    githubUrl.searchParams.set("state", state);
    githubUrl.searchParams.set("code_challenge", challenge);
    githubUrl.searchParams.set(
      "code_challenge_method",
      "S256"
    );

    // 6. Store OAuth state securely in HTTP-only cookies
    const response = NextResponse.redirect(githubUrl);

    const secure = process.env.NODE_ENV === "production";

    response.cookies.set("dsc_github_oauth_state", state, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });

    response.cookies.set(
      "dsc_github_oauth_verifier",
      verifier,
      {
        httpOnly: true,
        secure,
        sameSite: "lax",
        path: "/",
        maxAge: 600,
      }
    );

    return response;
  } catch (error) {
    console.error("GitHub OAuth start failed:", error);

    return NextResponse.redirect(
      new URL("/student/dashboard?github=oauth_error", request.url)
    );
  }
}
