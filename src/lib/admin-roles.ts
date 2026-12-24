// Granting and revoking the admin ("co-host") flag on another player's
// account — the logic behind POST /api/admin/roles, kept separate from the
// route so it can be unit-tested with a fake Supabase client.
//
// Reads go by the group (its `users` view, and group_members for who started
// it). Where the flag's kept, and so how it's changed, is in groups/roles.ts.
//
// The footgun this guards against is locking the owner out of admin:
//   1. You can't change your OWN flag from here. Without this, one slip on
//      "Remove admin" on your own row and nobody could fix it without SQL.
//   2. The last remaining admin can never be demoted (belt and braces — rule 1
//      already makes it impossible for a lone admin, but the check is cheap).
//   3. Whoever's the group's host can't be demoted by a co-host.
//   4. After a demotion we re-count admins. If two admins demoted each other at
//      the same instant and left zero, the demotion is rolled back.

import type { SupabaseClient } from "@supabase/supabase-js";

export type RoleChange = { userId: string; makeAdmin: boolean };

export const ROLE_SELF_BLOCKED =
  "You can't take your own access away, so you don't lock yourself out. Ask another co-host to do it.";
export const ROLE_LAST_ADMIN_BLOCKED =
  "They're the only host left. Make someone else a co-host first.";
export const ROLE_HOST_BLOCKED = "They're the host of this group, so that can't be taken away.";
export const ROLE_GENERIC_FAILURE = "Couldn't change that player's access. Nothing was changed.";

export type RoleChangeResult =
  | { ok: true; isAdmin: boolean; playerName: string; unchanged: boolean }
  | { ok: false; status: number; error: string };

/** Reads the request body; returns null for anything that isn't well formed. */
export function validateRoleChange(body: unknown): RoleChange | null {
  if (!body || typeof body !== "object") return null;
  const { userId, makeAdmin } = body as Record<string, unknown>;
  if (typeof userId !== "string" || userId.length < 10 || userId.length > 64) return null;
  if (typeof makeAdmin !== "boolean") return null;
  return { userId, makeAdmin };
}

async function countAdmins(sb: SupabaseClient): Promise<number | null> {
  const { count, error } = await sb
    .from("users")
    .select("user_id", { count: "exact", head: true })
    .eq("is_admin", true);
  return error ? null : (count ?? 0);
}

/**
 * Applies the change. `caller` must already have been verified as an admin by
 * the route; `sb` is the group's own client.
 */
export async function changeAdminRole(
  sb: SupabaseClient,
  caller: { id: string },
  change: RoleChange,
  set: (userId: string, cohost: boolean) => Promise<{ changed: boolean; failed: boolean }>,
): Promise<RoleChangeResult> {
  const fail = (status: number, error: string): RoleChangeResult => ({ ok: false, status, error });

  if (change.userId === caller.id) return fail(403, ROLE_SELF_BLOCKED);

  const { data: target, error: lookupError } = await sb
    .from("users")
    .select("user_id, player_name, is_admin")
    .eq("user_id", change.userId)
    .maybeSingle();
  if (lookupError) return fail(500, ROLE_GENERIC_FAILURE);
  if (!target) return fail(404, "That player doesn't have an account any more.");

  const playerName = String(target.player_name);
  if (target.is_admin === change.makeAdmin) {
    return { ok: true, isAdmin: change.makeAdmin, playerName, unchanged: true };
  }

  if (!change.makeAdmin) {
    const place = await sb.from("group_members").select("role").eq("user_id", change.userId).maybeSingle();
    if (place.error) return fail(500, ROLE_GENERIC_FAILURE);
    if (place.data?.role === "host") return fail(403, ROLE_HOST_BLOCKED);
    const before = await countAdmins(sb);
    if (before === null) return fail(500, ROLE_GENERIC_FAILURE);
    if (before <= 1) return fail(409, ROLE_LAST_ADMIN_BLOCKED);
  }

  // Only flip the row if it's still in the state we just read, so two admins
  // acting at once can't both "win".
  const { changed, failed } = await set(change.userId, change.makeAdmin);
  if (failed) return fail(500, ROLE_GENERIC_FAILURE);
  if (!changed) {
    return { ok: true, isAdmin: change.makeAdmin, playerName, unchanged: true };
  }

  if (!change.makeAdmin) {
    const after = await countAdmins(sb);
    if (after === 0) {
      await set(change.userId, true);
      return fail(409, ROLE_LAST_ADMIN_BLOCKED);
    }
  }

  return { ok: true, isAdmin: change.makeAdmin, playerName, unchanged: false };
}
