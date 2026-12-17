
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { appUrl, requiredEnv } from "@/lib/env";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, account_status, is_suspended")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "student") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (profile.is_suspended) {
    return NextResponse.redirect(
      new URL("/account-suspended", request.url)
    );
  }

  if (profile.account_status !== "approved") {
    return NextResponse.redirect(new URL("/pending", request.url));
  }

  const state = randomBytes(24).toString("hex");
  const verifier = randomBytes(32).toString("base64url");

  const challenge = createHash("sha256")
    .update(verifier)
    .digest("base64url");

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
  githubUrl.searchParams.set("code_challenge_method", "S256");

  const response = NextResponse.redirect(githubUrl);

  const secure = process.env.NODE_ENV === "production";

  response.cookies.set("dsc_github_oauth_state", state, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  response.cookies.set("dsc_github_oauth_verifier", verifier, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  return response;
}
