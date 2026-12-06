// Server-only: applies players' per-type notification switches
// (public.notification_preferences) to a recipient list.
//
// Fails open: if the table can't be read (e.g. the migration hasn't been
// applied yet) everyone keeps getting everything, as before the switches
// existed. Pass a service-role client.

import type { SupabaseClient } from "@supabase/supabase-js";
import { prefColumnFor, type NotificationType } from "@/lib/notification-types";

/** User ids that have switched `type` off. */
export async function optedOutUserIds(
  sb: SupabaseClient,
  type: NotificationType,
): Promise<{ ids: Set<string>; error: string | null }> {
  const column = prefColumnFor(type);
  try {
    const { data, error } = await sb
      .from("notification_preferences")
      .select("user_id")
      .eq(column, false);
    if (error) return { ids: new Set(), error: error.message };
    return {
      ids: new Set(((data ?? []) as { user_id: string }[]).map((r) => r.user_id)),
      error: null,
    };
  } catch (err) {
    return { ids: new Set(), error: err instanceof Error ? err.message : String(err) };
  }
}
