
import { createSupabaseAdminClient } from "@/lib/supabase-server";

type AdminAuditEvent = {
  adminId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
};

export async function logAdminAuditEvent({
  adminId,
  action,
  targetType,
  targetId = null,
  details = {},
}: AdminAuditEvent): Promise<boolean> {
  try {
    const supabase = createSupabaseAdminClient();

    const { error } = await supabase
      .from("admin_audit_logs")
      .insert({
        admin_id: adminId,
        action,
        target_type: targetType,
        target_id: targetId,
        details,
      });

    if (error) {
      console.error("Failed to create admin audit log:", error);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Admin audit logging error:", error);
    return false;
  }
}
