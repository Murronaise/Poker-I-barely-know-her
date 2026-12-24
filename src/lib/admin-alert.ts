// Resolves the admin(s) and pushes a short alert to their devices — backlog
// F5 ("an alert to your phone on failure"). No hardcoded admin name or id:
// the same reasoning as src/lib/auth.ts — admin status lives only in
// `users.is_admin`, read via the service-role client so this works from a
// cron route with no logged-in session.

import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { sendWebPushToUsers } from "@/lib/web-push";
import type { PushResult } from "@/lib/push";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Every account currently flagged `is_admin = true`, as auth user ids. */
export async function resolveAdminUserIds(): Promise<string[]> {
  const sb = createSupabaseServiceClient();
  const { data, error } = await sb.from("users").select("user_id").eq("is_admin", true);
  if (error) {
    console.error("[admin-alert] resolving admins failed:", error.message);
    return [];
  }
  return (data ?? [])
    .map((row) => (row as { user_id: string | null }).user_id)
    .filter((id): id is string => Boolean(id));
}

/** The same, but to the hosts of the group `sb` is kept to, about that group. Never throws. */
export async function alertHosts(sb: SupabaseClient, title: string, body: string, webUrl = "/admin"): Promise<PushResult> {
  try {
    const { data, error } = await sb.from("users").select("user_id").eq("is_admin", true);
    if (error) throw new Error(`finding the hosts: ${error.message}`);
    const hosts = (data as { user_id: string | null }[]).flatMap((h) => (h.user_id ? [h.user_id] : []));
    return await sendWebPushToUsers(hosts, { title, body, webUrl }, sb);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[admin-alert] telling the hosts failed:", message);
    return { sent: 0, errors: [message] };
  }
}

/**
 * For the app itself going wrong. Something about a group is alertHosts().
 * Push a short alert to every admin's subscribed devices. Never throws — a
 * failed alert must not block the error response it's reported alongside.
 */
export async function alertAdmins(title: string, body: string, url = "/admin"): Promise<PushResult> {
  try {
    const adminIds = await resolveAdminUserIds();
    if (adminIds.length === 0) {
      return { sent: 0, errors: ["admin-alert: no admin accounts found"] };
    }
    return await sendWebPushToUsers(adminIds, { title, body, url }, createSupabaseServiceClient());
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[admin-alert] failed:", message);
    return { sent: 0, errors: [message] };
  }
}
