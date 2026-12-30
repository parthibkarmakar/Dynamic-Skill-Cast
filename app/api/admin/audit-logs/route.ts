
import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Verify administrator session.
    const session = await createSupabaseServerClient();

    const {
      data: { user },
      error,
    } = await session.auth.getUser();

    if (error || !user?.email) {
      return NextResponse.json(
        { error: "Please sign in to continue." },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Administrator email verification is required." },
        { status: 403 }
      );
    }

    const allowedEmails = (
      process.env.PLATFORM_ADMIN_EMAILS || ""
    )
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

    // Verify that the administrator is not suspended.
    const { data: adminProfile, error: adminProfileError } =
      await admin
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
        { error: "Suspended administrators cannot access audit logs." },
        { status: 403 }
      );
    }

    // Load the latest 100 administrator actions.
    const { data: logs, error: logsError } = await admin
      .from("admin_audit_logs")
      .select(
        "id, admin_id, action, target_type, target_id, details, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (logsError) throw logsError;

    const adminIds = [
      ...new Set(
        (logs || [])
          .map((log) => log.admin_id)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    // Load administrator names.
    const { data: profiles, error: profilesError } =
      adminIds.length
        ? await admin
            .from("profiles")
            .select("id, full_name, role")
            .in("id", adminIds)
        : { data: [], error: null };

    if (profilesError) throw profilesError;

    const profileMap = new Map(
      (profiles || []).map((profile) => [
        profile.id,
        profile,
      ])
    );

    const auditLogs = (logs || []).map((log) => {
      const adminProfile = log.admin_id
        ? profileMap.get(log.admin_id)
        : null;

      return {
        ...log,
        adminName:
          adminProfile?.full_name || "Unknown administrator",
      };
    });

    return NextResponse.json({
      success: true,
      logs: auditLogs,
    });
  } catch (error) {
    console.error("Admin audit logs GET error:", error);

    return NextResponse.json(
      { error: "Could not load administrator audit logs." },
      { status: 500 }
    );
  }
}
