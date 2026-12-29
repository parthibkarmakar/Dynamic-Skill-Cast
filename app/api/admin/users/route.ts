
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

export async function GET(request: Request) {
  try {
    // Verify the logged-in user
    const session = await createSupabaseServerClient();

    const {
      data: { user },
    } = await session.auth.getUser();

    if (!user?.email) {
      return NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      );
    }

    // Require verified email
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Email verification required." },
        { status: 403 }
      );
    }

    // Verify platform administrator access
    const allowedEmails = (process.env.PLATFORM_ADMIN_EMAILS || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedEmails.includes(user.email.toLowerCase())) {
      return NextResponse.json(
        { error: "Platform administrator access required." },
        { status: 403 }
      );
    }

    const admin = createSupabaseAdminClient();

    // Verify administrator profile and account status
    const { data: adminProfile, error: adminProfileError } = await admin
      .from("profiles")
      .select("id, is_suspended, account_status")
      .eq("id", user.id)
      .maybeSingle();

    if (adminProfileError || !adminProfile) {
      return NextResponse.json(
        { error: "Administrator profile could not be verified." },
        { status: 403 }
      );
    }

    if (
      adminProfile.is_suspended ||
      adminProfile.account_status === "suspended"
    ) {
      return NextResponse.json(
        { error: "This administrator account is suspended." },
        { status: 403 }
      );
    }

    // Read query parameters
    const { searchParams } = new URL(request.url);

    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const role = searchParams.get("role") || "all";
    const status = searchParams.get("status") || "all";

    const requestedPage = Number(searchParams.get("page") || 1);
    const requestedLimit = Number(searchParams.get("limit") || 20);

    const page = Number.isInteger(requestedPage)
      ? Math.max(1, requestedPage)
      : 1;

    const limit = Number.isInteger(requestedLimit)
      ? Math.min(100, Math.max(1, requestedLimit))
      : 20;

    // Fetch users using the server-side admin client
    let query = admin
      .from("profiles")
      .select(
        "id, full_name, role, account_status, is_suspended, created_at",
        { count: "exact" }
      )
      .order("created_at", { ascending: false });

    if (role !== "all") {
      if (!["student", "recruiter", "college"].includes(role)) {
        return NextResponse.json(
          { error: "Invalid role filter." },
          { status: 400 }
        );
      }

      query = query.eq("role", role);
    }

    if (status !== "all") {
      if (!["approved", "pending", "rejected"].includes(status)) {
        return NextResponse.json(
          { error: "Invalid account status filter." },
          { status: 400 }
        );
      }

      query = query.eq("account_status", status);
    }

    const { data: profiles, error: profilesError } = await query;

    if (profilesError) throw profilesError;

    const users = profiles || [];
    const userIds = users.map((profile) => profile.id);

    // Fetch email addresses separately
    const { data: contacts, error: contactsError } = userIds.length
      ? await admin
          .from("profile_contacts")
          .select("user_id, email")
          .in("user_id", userIds)
      : { data: [], error: null };

    if (contactsError) throw contactsError;

    const emailByUserId = new Map(
      (contacts || []).map((contact) => [
        contact.user_id,
        contact.email || "",
      ])
    );

    // Combine profile and contact information
    let results = users.map((profile) => ({
      ...profile,
      email: emailByUserId.get(profile.id) || "",
    }));

    // Search by name or email
    if (search) {
      results = results.filter(
        (profile) =>
          (profile.full_name || "").toLowerCase().includes(search) ||
          profile.email.toLowerCase().includes(search)
      );
    }

    // Pagination
    const total = results.length;
    const totalPages = Math.ceil(total / limit);
    const start = (page - 1) * limit;

    return NextResponse.json({
      success: true,
      users: results.slice(start, start + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error("Admin users API error:", error);

    return NextResponse.json(
      { error: "Could not retrieve users." },
      { status: 500 }
    );
  }
}
