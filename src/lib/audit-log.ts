// Append-only audit log. Every admin action that mutates state writes an
// audit row so we have a paper trail across devices — settlement toggles,
// deletes, restores, edits, alias additions, etc.
//
// Writes are fire-and-forget: we never want a slow audit insert to block
// the user-visible action. Errors are logged to console; the audit row is
// best-effort.

import { createSupabaseBrowserClient } from "./supabase/client";

export type AuditEntityType = "game" | "settlement" | "player" | "note" | "alias" | "settings";

/**
 * Insert one audit row, best-effort. Resolves to true on success and false
 * on any failure — callers should not branch on the result; the audit log
 * is observational, not a gate.
 */
export async function recordAudit(
  entityType: AuditEntityType,
  entityId: string,
  action: string,
  details?: Record<string, unknown>,
): Promise<boolean> {
  try {
    const sb = createSupabaseBrowserClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return false;
    // Try to grab the actor's display name from their users row so the
    // audit panel can show "Toby deleted game X" without a per-row join.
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
