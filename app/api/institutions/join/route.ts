
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // 1. Authenticate the student.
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

    // 2. Confirm that this is an approved, active student.
    const { data: profile, error: profileError } = await session
      .from("profiles")
      .select("role,account_status,is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "student" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "Approved, active student access is required." },
        { status: 403 }
      );
    }

    // 3. Validate the request body.
    let body: {
      consent?: unknown;
      inviteCode?: unknown;
      batchYear?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    if (body.consent !== true) {
      return NextResponse.json(
        {
          error:
            "Please confirm that you agree to share your basic profile information with the institution. Assessment sharing remains optional.",
        },
        { status: 400 }
      );
    }

    const inviteCode =
      typeof body.inviteCode === "string"
        ? body.inviteCode.trim().toUpperCase()
        : "";

    if (!/^[A-F0-9]{8}$/.test(inviteCode)) {
      return NextResponse.json(
        { error: "Enter a valid 8-character invite code." },
        { status: 400 }
      );
    }

    const batchYear = Number(body.batchYear);
    const currentYear = new Date().getFullYear();

    if (
      !Number.isInteger(batchYear) ||
      batchYear < currentYear - 2 ||
      batchYear > currentYear + 8
    ) {
      return NextResponse.json(
        { error: "Enter a valid expected graduation year." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();

    // 4. Find the institution.
    const { data: institution, error: institutionError } =
      await admin
        .from("institutions")
        .select("id,name,owner_id")
        .eq("invite_code", inviteCode)
        .maybeSingle();

    if (institutionError) throw institutionError;

    if (!institution) {
      return NextResponse.json(
        { error: "That invite code was not found." },
        { status: 404 }
      );
    }

    // 5. Ensure the institution has an active, approved TPO owner.
    const { data: institutionOwner, error: ownerError } =
      await admin
        .from("profiles")
        .select("role,account_status,is_suspended")
        .eq("id", institution.owner_id)
        .maybeSingle();

    if (ownerError) throw ownerError;

    if (
      !institutionOwner ||
      institutionOwner.role !== "college" ||
      institutionOwner.account_status !== "approved" ||
      institutionOwner.is_suspended
    ) {
      return NextResponse.json(
        {
          error:
            "This institution is currently unable to accept join requests.",
        },
        { status: 403 }
      );
    }

    // 6. Check existing institution membership.
    const { data: membership, error: membershipError } =
      await admin
        .from("institution_members")
        .select("institution_id")
        .eq("student_id", user.id)
        .maybeSingle();

    if (membershipError) throw membershipError;

    if (membership) {
      return NextResponse.json(
        {
          error:
            membership.institution_id === institution.id
              ? "You already belong to this institution."
              : "You already belong to another institution. Leave your current institution before requesting another.",
        },
        { status: 409 }
      );
    }

    // 7. Prevent multiple pending requests.
    const { data: existingRequest, error: requestError } =
      await admin
        .from("institution_join_requests")
        .select("id,status,institution_id")
        .eq("student_id", user.id)
        .eq("status", "pending")
        .maybeSingle();

    if (requestError) throw requestError;

    if (existingRequest) {
      return NextResponse.json(
        {
          error:
            existingRequest.institution_id === institution.id
              ? "Your request to this institution is already pending."
              : "You already have a pending request to another institution. Wait for its review before applying elsewhere.",
          status: "pending",
        },
        { status: 409 }
      );
    }

    // 8. Submit a request. Do NOT create institution membership here.
    const { data: joinRequest, error: insertError } = await admin
      .from("institution_join_requests")
      .insert({
        institution_id: institution.id,
        student_id: user.id,
        batch_year: batchYear,
        consented_at: new Date().toISOString(),
        status: "pending",
      })
      .select("id,status")
      .single();

    if (insertError) {
      // Handles simultaneous submissions caught by the unique index.
      if (insertError.code === "23505") {
        return NextResponse.json(
          {
            error:
              "You already have a pending institution request.",
            status: "pending",
          },
          { status: 409 }
        );
      }

      throw insertError;
    }

    return NextResponse.json(
      {
        success: true,
        status: "pending",
        requestId: joinRequest.id,
        institutionName: institution.name,
        message:
          "Your request has been sent to the institution. You will become a member only after the College/TPO administrator approves it.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Institution join request failed:", error);

    return NextResponse.json(
      {
        error:
          "Could not submit your institution request. Please try again.",
      },
      { status: 500 }
    );
  }
}
