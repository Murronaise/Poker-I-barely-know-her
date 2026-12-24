// Server- and browser-safe lookups of "still plausibly running" live games.
// Kept out of live-games-db.ts because that module is "use client": a server
// component calling one of its exports throws before any .catch() can run,
// which took down the whole /admin page.

import type { SupabaseClient } from "@supabase/supabase-js";
import { savedPointsNightIds } from "./points-nights-db";

/**
 * A live row untouched for this long is treated as abandoned. Matches the
 * sessionStorage pointer's staleness window in live-game-store.ts.
 */
const ACTIVE_WINDOW_MS = 18 * 60 * 60 * 1000;

type TestFlagRow = { id: string; updated_at: string; test?: unknown };

/**
 * Of a set of candidate rows, which ids are already finalized into `games`
 * (End Game saved the game but the live-row delete didn't land). Shared by
 * fetchActiveLiveGame and fetchLeftoverLiveGames so both agree on what counts
 * as "still an unfinished live game" vs. one that only looks abandoned.
 */
async function finalizedIds(client: SupabaseClient, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const [{ data: finished }, forPoints] = await Promise.all([
    client.from("games").select("id").in("id", ids),
    savedPointsNightIds(client, ids),
  ]);
  return new Set([...((finished ?? []) as { id: string }[]).map((g) => g.id), ...forPoints]);
}

/**
 * Newest live game that's still plausibly running, for "Resume Live Session"
 * on a device whose sessionStorage has nothing (new tab, phone, iOS relaunch).
 * Skips rows whose id is already in `games` (End Game saved it but the
 * live-row delete didn't land) and admin test games. Never throws; resolves null on any failure.
 */
export async function fetchActiveLiveGame(
  client: SupabaseClient,
): Promise<{ id: string; updatedAt: string } | null> {
  try {
    const since = new Date(Date.now() - ACTIVE_WINDOW_MS).toISOString();
    const { data, error } = await client
      .from("live_games")
      .select("id, updated_at, test:state->meta->test")
      .gte("updated_at", since)
      .order("updated_at", { ascending: false })
      .limit(5);
    if (error || !data || data.length === 0) return null;
    // Admin test games never surface as "the" live game (LIVE badge,
    // Resume Live Session); they're reached from /admin/test-games.
    const rows = (data as TestFlagRow[]).filter((r) => r.test !== true);
    if (rows.length === 0) return null;
    const done = await finalizedIds(client, rows.map((r) => r.id));
    const live = rows.find((r) => !done.has(r.id));
    return live ? { id: live.id, updatedAt: live.updated_at } : null;
  } catch {
    return null;
  }
}

export type LeftoverLiveGame = {
  id: string;
  /** `state.meta.venue`, same field the live game pages derive "venue" from. */
  venue: string | null;
  updatedAt: string;
};

/**
 * Every `live_games` row that isn't an admin test game and isn't already
 * finalized into `games` — the "leftover live games" list for /admin. Unlike
 * fetchActiveLiveGame this has no staleness window: an abandoned table from
 * weeks ago is exactly what this list exists to surface, so an admin can
 * Discard it. Shares the same two filters fetchActiveLiveGame uses (skip
 * admin test games, skip rows already finalized) rather than re-deriving
 * "still running vs. abandoned" differently. Throws on error.
 */
export async function fetchLeftoverLiveGames(
  client: SupabaseClient,
): Promise<LeftoverLiveGame[]> {
  const { data, error } = await client
    .from("live_games")
    .select("id, updated_at, test:state->meta->test, venue:state->meta->venue")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  type Row = TestFlagRow & { venue?: unknown };
  const rows = ((data ?? []) as Row[]).filter((r) => r.test !== true);
  if (rows.length === 0) return [];
  const done = await finalizedIds(client, rows.map((r) => r.id));
  return rows
    .filter((r) => !done.has(r.id))
    .map((r) => ({
      id: r.id,
      updatedAt: r.updated_at,
      venue: typeof r.venue === "string" && r.venue.trim() ? r.venue : null,
    }));
}
