// Shared "who has game alerts (push) on" lookup — backlog F1 (Admin home's
// "Alerts on: X of Y players" card, src/components/admin/AdminHomeCards.tsx)
// and G4 (Site Activity's trimmed-down "who has alerts on" column). Both
// want the same answer; this is the one place that computes it so they can't
// drift apart.
//
// X = distinct user_id reachable by push: at least one row in EITHER
// push_tokens (the native/Expo app) OR web_push_subscriptions (a browser or
// home-screen install) — see reachablePushUserIds() in push-sends.ts, the
// same "reachable" definition the real reminder senders use.
// Y = how many people are on the app: every account that's been used at least
// once (only someone who's been in can turn alerts on).

import type { SupabaseClient } from "@supabase/supabase-js";
import { reachablePushUserIds } from "@/lib/push-sends";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { unusedLogins } from "@/lib/unused-logins";

export type AdminAlertsUser = {
  userId: string;
  name: string;
  on: boolean;
};

export type AdminAlertsStatus = {
  onCount: number;
  totalCount: number;
  users: AdminAlertsUser[];
};

/**
 * `sb` (the cookie-bound admin session) can read every `users` row under its
 * own RLS ("select own or admin"), but push_tokens/web_push_subscriptions
 * only grant SELECT on a user's own row — there is no admin-read-all policy
 * for either, so reading every row needs the service-role client, same as
 * the reminder senders. This is read-only and touches no other table.
 */
export async function loadAdminAlertsStatus(sb: SupabaseClient): Promise<AdminAlertsStatus | null> {
  try {
    const { data: users, error: usersErr } = await sb
      .from("users")
      .select("user_id, player_name")
      .order("player_name", { ascending: true });
    if (usersErr) return null;

    const service = createSupabaseServiceClient();
    const [reachable, unused] = await Promise.all([reachablePushUserIds(service), unusedLogins(service)]);
    const onIds = new Set(reachable);
    const rows = ((users ?? []) as { user_id: string; player_name: string }[]).filter((u) => onIds.has(u.user_id) || !unused.has(u.user_id));

    const usersOut: AdminAlertsUser[] = rows.map((u) => ({
      userId: u.user_id,
      name: u.player_name,
      on: onIds.has(u.user_id),
    }));
    return { onCount: onIds.size, totalCount: rows.length, users: usersOut };
  } catch {
    return null;
  }
}
