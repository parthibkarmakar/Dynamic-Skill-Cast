
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=callback_error", url.origin)
    );
  }

  try {
    const supabase = await createSupabaseServerClient();

    const { error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);

    if (exchangeError) {
      return NextResponse.redirect(
        new URL("/login?error=callback_error", url.origin)
      );
    }

    const { user, profile } = await getCurrentProfile(supabase);

    if (!user || !user.email_confirmed_at) {
      return NextResponse.redirect(
        new URL("/login?error=email_verification_required", url.origin)
      );
    }

    if (!profile) {
      return NextResponse.redirect(
        new URL("/login?error=profile_not_found", url.origin)
      );
    }

    // Suspended accounts cannot access dashboards.
    if (
      profile.is_suspended ||
      profile.account_status === "suspended"
    ) {
      return NextResponse.redirect(
        new URL("/account-suspended", url.origin)
      );
    }

    // Platform administrator access takes priority over normal roles.
    const adminEmails = (
      process.env.PLATFORM_ADMIN_EMAILS ?? ""
    )
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    const userEmail = user.email?.trim().toLowerCase();

    if (userEmail && adminEmails.includes(userEmail)) {
      return NextResponse.redirect(
        new URL("/admin", url.origin)
      );
    }

    // Students only require verified email.
    if (profile.role === "student") {
      return NextResponse.redirect(
        new URL("/student/dashboard", url.origin)
      );
    }

    // College / TPO accounts require administrator approval.
    if (profile.role === "college") {
      return NextResponse.redirect(
        new URL(
          profile.account_status === "approved"
            ? "/college/dashboard"
            : "/organization-application",
          url.origin
        )
      );
    }

    // Recruiter accounts require administrator approval.
    if (profile.role === "recruiter") {
      return NextResponse.redirect(
        new URL(
          profile.account_status === "approved"
            ? "/recruiter/dashboard"
            : "/organization-application",
          url.origin
        )
      );
    }

    return NextResponse.redirect(
      new URL("/login?error=callback_error", url.origin)
    );
  } catch (error) {
    console.error("Auth callback error:", error);

    return NextResponse.redirect(
      new URL("/login?error=callback_error", url.origin)
    );
  }
}
