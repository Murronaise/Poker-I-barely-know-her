// Server- and browser-safe lookup of the running live game. Kept out of
// live-games-db.ts because that module is "use client": a server component
// calling one of its exports throws before any .catch() can run, which took
// down the whole /admin page.

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A live row untouched for this long is treated as abandoned. Matches the
 * sessionStorage pointer's staleness window in live-game-store.ts.
 */
const ACTIVE_WINDOW_MS = 18 * 60 * 60 * 1000;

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
    const rows = (data as { id: string; updated_at: string; test?: unknown }[])
      .filter((r) => r.test !== true);
    if (rows.length === 0) return null;
    const { data: finished } = await client
      .from("games")
      .select("id")
      .in(
        "id",
        rows.map((r) => r.id),
      );
    const done = new Set(((finished ?? []) as { id: string }[]).map((g) => g.id));
    const live = rows.find((r) => !done.has(r.id));
    return live ? { id: live.id, updatedAt: live.updated_at } : null;
  } catch {
    return null;
  }
}
