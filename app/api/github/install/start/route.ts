import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getGithubConnection } from "@/lib/github";
import { requiredEnv } from "@/lib/env";
export async function GET(request: Request) {
  const s = await createSupabaseServerClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const { data: profile } = await s
    .from("profiles")
    .select("role,account_status,is_suspended")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "student")
    return NextResponse.redirect(new URL("/", request.url));
  if (profile.is_suspended)
    return NextResponse.redirect(
        new URL("/account-suspended", request.url),
    );
  if (profile.account_status !== "approved")
    return NextResponse.redirect(new URL("/pending", request.url));
  const connection = await getGithubConnection(user.id);
  if (!connection?.user_token_encrypted)
    return NextResponse.redirect(
      new URL("/student/dashboard?github=authorize_first", request.url),
    );
  const state = randomBytes(24).toString("hex");
  const installUrl = new URL(
    `https://github.com/apps/${requiredEnv("GITHUB_APP_SLUG")}/installations/new`,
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
}
