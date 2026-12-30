
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export const runtime = "nodejs";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Authenticate the reviewer.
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

    // 2. Only approved, active College/TPO accounts may review requests.
    const { data: profile, error: profileError } = await session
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
        { error: "Approved College/TPO access is required." },
        { status: 403 }
      );
    }

    // 3. Validate request ID.
    const { id } = await context.params;

    if (!uuidPattern.test(id)) {
      return NextResponse.json(
        { error: "Invalid join request ID." },
        { status: 400 }
      );
    }

    // 4. Validate decision.
    let body: {
      decision?: unknown;
      rejectionReason?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const decision =
      typeof body.decision === "string"
        ? body.decision.trim().toLowerCase()
        : "";

    if (!["approved", "rejected"].includes(decision)) {
      return NextResponse.json(
        { error: "Choose approve or reject." },
        { status: 400 }
      );
    }

    const rejectionReason =
      typeof body.rejectionReason === "string"
        ? body.rejectionReason.trim().slice(0, 500)
        : null;

    const admin = createSupabaseAdminClient();

    // 5. Verify that this request belongs to the reviewer's institution.
    const { data: institution, error: institutionError } =
      await admin
        .from("institutions")
        .select("id,name")
        .eq("owner_id", user.id)
        .maybeSingle();

    if (institutionError) throw institutionError;

    if (!institution) {
      return NextResponse.json(
        { error: "Your institution workspace was not found." },
        { status: 404 }
      );
    }

    const { data: joinRequest, error: requestError } =
      await admin
        .from("institution_join_requests")
        .select("id,status,institution_id")
        .eq("id", id)
        .eq("institution_id", institution.id)
        .maybeSingle();

    if (requestError) throw requestError;

    if (!joinRequest) {
      return NextResponse.json(
        { error: "Join request not found in your institution." },
        { status: 404 }
      );
    }

    if (joinRequest.status !== "pending") {
      return NextResponse.json(
        { error: "This request has already been reviewed." },
        { status: 409 }
      );
    }

    // 6. Execute the atomic database review function.
    const { data: result, error: reviewError } = await admin.rpc(
      "review_institution_join_request",
      {
        p_request_id: id,
        p_reviewer_id: user.id,
        p_decision: decision,
        p_rejection_reason:
          decision === "rejected" ? rejectionReason : null,
      }
    );

    if (reviewError) {
      console.error("Institution request review RPC failed:", reviewError);

      return NextResponse.json(
        {
          error:
            reviewError.message ||
            "Could not process this institution request.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      status: decision,
      institutionName: institution.name,
      result,
      message:
        decision === "approved"
          ? "Student approved and added to your institution."
          : "Student join request rejected.",
    });
  } catch (error) {
    console.error("Institution request review failed:", error);

    return NextResponse.json(
      {
        error: "Could not review the request. Please try again.",
      },
      { status: 500 }
    );
  }
}
