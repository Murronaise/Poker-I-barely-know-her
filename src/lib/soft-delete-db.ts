// Supabase-backed soft-delete overlay for historical games. Replaces the
// localStorage-only `deletedGameIds` set with a synced table so an admin
// deleting a game from one device sees it gone everywhere — and so the
// "restore" affordance can list previously-deleted games across the org.
//
// Reads are public (RLS allows SELECT for everyone) so the games index can
// hide deleted entries without an authed round-trip. Writes are admin-only.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";
import { recordAudit } from "./audit-log";
import { refreshSharedDataSafely } from "./refresh-shared-data";
import { makeSureGone } from "./really-gone";

const TABLE = "deleted_games";

export type DeletedGameRecord = {
  gameId: string;
  deletedAt: string;
  deletedBy: string | null;
  reason: string | null;
};

/** Lower-cost lookup: just the set of deleted game ids. */
export async function fetchDeletedGameIds(
  client: SupabaseClient,
): Promise<Set<string>> {
  try {
    const { data, error } = await client.from(TABLE).select("game_id");
    if (error || !data) return new Set();
    return new Set(data.map((r: { game_id: string }) => r.game_id));
  } catch {
    return new Set();
  }
}

/**
 * Same as `fetchDeletedGameIds`, but a failed read throws instead of
 * resolving to "nothing is deleted". Server paths that decide what to show,
 * push or remind about use this so a blip can't bring deleted games back.
 */
export async function fetchDeletedGameIdsOrThrow(
  client: SupabaseClient,
): Promise<Set<string>> {
  const { data, error } = await client.from(TABLE).select("game_id");
  if (error) throw new Error(`deleted games read: ${error.message}`);
  return new Set((data ?? []).map((r: { game_id: string }) => r.game_id));
}

/**
 * Is this one game soft-deleted? Throws if the read fails, so callers can
 * refuse (or show a retry) rather than treat "couldn't check" as "fine".
 */
export async function isGameDeletedOrThrow(
  client: SupabaseClient,
  gameId: string,
): Promise<boolean> {
  const { data, error } = await client
    .from(TABLE)
    .select("game_id")
    .eq("game_id", gameId)
    .maybeSingle();
  if (error) throw new Error(`deleted games read: ${error.message}`);
  return Boolean(data);
}

/** Richer listing for the admin restore page — includes timestamps. */
export async function fetchDeletedGameRecords(
  client: SupabaseClient,
): Promise<DeletedGameRecord[]> {
  try {
    const { data, error } = await client
      .from(TABLE)
      .select("game_id, deleted_at, deleted_by, reason")
      .order("deleted_at", { ascending: false });
    if (error || !data) return [];
    return data.map((r: {
      game_id: string;
      deleted_at: string;
      deleted_by: string | null;
      reason: string | null;
    }) => ({
      gameId: r.game_id,
      deletedAt: r.deleted_at,
      deletedBy: r.deleted_by,
      reason: r.reason,
    }));
  } catch {
    return [];
  }
}

export async function softDeleteGame(
  gameId: string,
  reason?: string,
): Promise<void> {
  const sb = createSupabaseBrowserClient();
  const { data: { user } } = await sb.auth.getUser();
  const { error } = await sb.from(TABLE).insert({
    game_id: gameId,
    deleted_by: user?.id ?? null,
    reason: reason ?? null,
  });
  // 23505: another phone got there first, which is what was wanted.
  if (error && error.code !== "23505") throw error;
  await refreshSharedDataSafely();
  // Best-effort audit. Fire-and-forget so a slow audit insert doesn't
  // delay the UI update.
  void recordAudit("game", gameId, "soft_delete", reason ? { reason } : undefined);
}

export async function restoreGame(gameId: string): Promise<void> {
  const sb = createSupabaseBrowserClient();
  const { data: removed, error } = await sb.from(TABLE).delete().eq("game_id", gameId).select("game_id");
  if (error) throw error;
  await makeSureGone(removed, () => sb.from(TABLE).select("game_id").eq("game_id", gameId));
  await refreshSharedDataSafely();
  void recordAudit("game", gameId, "restore");
}
