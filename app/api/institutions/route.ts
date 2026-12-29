
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // 1. Authenticate TPO
    const session = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await session.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 }
      );
    }

    // 2. Verify approved College / TPO account
    const { data: profile, error: profileError } =
      await session
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", user.id)
        .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "college" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved College / TPO access is required." },
        { status: 403 }
      );
    }

    // 3. Validate request body
    let body: { name?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    if (name.length < 3 || name.length > 160) {
      return NextResponse.json(
        {
          error:
            "Institution name must be between 3 and 160 characters.",
        },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Prevent duplicate institution workspace
    const { data: existing, error: existingError } =
      await admin
        .from("institutions")
        .select("id")
        .eq("owner_id", user.id)
        .maybeSingle();

    if (existingError) throw existingError;

    if (existing) {
      return NextResponse.json(
        { error: "Your institution workspace already exists." },
        { status: 409 }
      );
    }

    // 5. Generate invitation code and create workspace
    const inviteCode = randomBytes(4)
      .toString("hex")
      .toUpperCase();

    const { data: institution, error: insertError } =
      await admin
        .from("institutions")
        .insert({
          owner_id: user.id,
          name,
          invite_code: inviteCode,
        })
        .select("id,name,invite_code")
        .single();

    if (insertError) throw insertError;

    return NextResponse.json(
      {
        success: true,
        institution,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Institution creation failed:", error);

    return NextResponse.json(
      {
        error:
          "Could not create institution. Please try again.",
      },
      { status: 500 }
    );
  }
}
