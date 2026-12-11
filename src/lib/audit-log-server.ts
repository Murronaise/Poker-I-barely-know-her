// Server-side twin of recordAudit (audit-log.ts, which uses the browser
// client). For route handlers: writes one audit_log row with the caller's own
// cookie session, so the RLS rule (actor_id must be the signed-in user) is
// the guard. Best effort and awaited: a failed audit insert is logged but
// never blocks or fails the action itself.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditEntityType } from "./audit-log";

export async function recordAuditServer(
  sb: SupabaseClient,
  user: { id: string },
  entityType: AuditEntityType,
  entityId: string,
  action: string,
  details?: Record<string, unknown>,
): Promise<boolean> {
  try {
    const { data: profile } = await sb
      .from("users")
      .select("player_name")
      .eq("user_id", user.id)
      .maybeSingle();
    const { error } = await sb.from("audit_log").insert({
      actor_id: user.id,
      actor_name: profile?.player_name ?? null,
      entity_type: entityType,
      entity_id: entityId,
      action,
      details: details ?? null,
    });
    if (error) {
      console.warn("[audit] insert failed", error);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[audit] unexpected error", err);
    return false;
  }
}
