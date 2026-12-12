// Server-side, cached read of the data every visitor sees the same way:
// games (with players), deleted-game ids, player avatars, the public player
// directory (who has an account) and settlement ticks. Home, leaderboards,
// stats and profiles render from this on the server, so a phone gets the
// numbers in the HTML instead of downloading the app and then making a dozen
// Supabase calls itself.
//
// SERVER ONLY: imports next/cache. Client components get this data as props.
//
// Freshness: everything is cached under one tag, SHARED_DATA_TAG. Every
// write to these tables in the app calls `refreshSharedData()` (a server
// action, src/app/actions/shared-data.ts) or, in route handlers,
// `revalidateTag(SHARED_DATA_TAG, { expire: 0 })`, so a saved / edited /
// deleted / settled game shows straight away. SAFETY_REVALIDATE_SECONDS is a
// backstop for changes made outside the app (e.g. in the Supabase dashboard).
//
// Personal data (who is signed in, admin status, RSVPs) is never read here:
// this uses the anonymous key with no cookies, so it only ever sees what RLS
// shows to everyone.

import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { HistoricalGame } from "./historical-games";
import { fetchSavedGamesOrThrow } from "./games-db";
import { getEffectiveHistoricalGamesWith } from "./game-store";
import { SHARED_DATA_TAG } from "./shared-data-tag";

export { SHARED_DATA_TAG };

/** Backstop refresh for edits made outside the app. Keep in step with the
 *  `revalidate` exported by the pages that use this. */
export const SAFETY_REVALIDATE_SECONDS = 300;

export type DirectoryEntry = { userId: string; playerName: string };

export type SharedData = {
  /** Effective games, newest first (same as fetchEffectiveGames). */
  games: HistoricalGame[];
  /** players.name -> avatar_url, only players with a picture. */
  avatarMap: Record<string, string>;
  /** Registered accounts (user_directory), newest first, capped at 500. */
  directory: DirectoryEntry[];
  /** [game_id, player_key] pairs ticked off as paid. */
  settlements: [string, string][];
  /** Every known player name (players table + registered accounts + anyone who
   *  has appeared in a game), for resolving a profile-page slug back to the
   *  real stored name. */
  allPlayerNames: string[];
};

function anonClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

// Throws on any read error so a failed read is never cached; the caller
// falls back to an uncached, fail-soft read.
async function loadSharedData(): Promise<SharedData> {
  const sb = anonClient();
  const [saved, deleted, players, directory, settlements] = await Promise.all([
    fetchSavedGamesOrThrow(sb),
    sb.from("deleted_games").select("game_id"),
    sb.from("players").select("name, avatar_url"),
    sb
      .from("user_directory")
      .select("user_id, player_name")
      .order("created_at", { ascending: false })
      .limit(500),
    sb.from("game_settlements").select("game_id, player_key"),
  ]);
  for (const r of [deleted, players, directory, settlements]) {
    if (r.error) throw r.error;
  }

  const deletedIds = new Set(
    (deleted.data ?? []).map((r: { game_id: string }) => r.game_id),
  );
  const avatarMap: Record<string, string> = {};
  (players.data ?? []).forEach((p: { name: string; avatar_url: string | null }) => {
    if (p.avatar_url) avatarMap[p.name] = p.avatar_url;
  });

  const games = getEffectiveHistoricalGamesWith(deletedIds, saved);
  const directoryEntries: DirectoryEntry[] = (directory.data ?? [])
    .filter((r: { user_id: string | null; player_name: string | null }) => r.user_id && r.player_name)
    .map((r: { user_id: string; player_name: string }) => ({
      userId: r.user_id,
      playerName: r.player_name,
    }));

  // Union of every name we know about, deduped case-sensitively (we need the
  // real stored casing to resolve a profile-page slug back to the real name).
  const allPlayerNamesSet = new Set<string>();
  (players.data ?? []).forEach((p: { name: string }) => allPlayerNamesSet.add(p.name));
  directoryEntries.forEach((d) => allPlayerNamesSet.add(d.playerName));
  games.forEach((g) => g.players.forEach((p) => allPlayerNamesSet.add(p.name)));

  return {
    games,
    avatarMap,
    directory: directoryEntries,
    settlements: (settlements.data ?? []).map(
      (r: { game_id: string; player_key: string }) => [r.game_id, r.player_key] as [string, string],
    ),
    allPlayerNames: Array.from(allPlayerNamesSet),
  };
}

const getCachedSharedData = unstable_cache(loadSharedData, ["shared-data-v1"], {
  tags: [SHARED_DATA_TAG],
  revalidate: SAFETY_REVALIDATE_SECONDS,
});

/**
 * The shared data, from the server cache when warm. Never throws: if
 * Supabase is unreachable it returns the hardcoded seed games and empty
 * extras (what the pages showed before when a fetch failed), uncached, so
 * the next request tries again.
 */
export async function getSharedData(): Promise<SharedData> {
  try {
    return await getCachedSharedData();
  } catch (err) {
    console.error("[shared-data] falling back to seed data:", err);
    const fallbackGames = getEffectiveHistoricalGamesWith(new Set());
    return {
      games: fallbackGames,
      avatarMap: {},
      directory: [],
      settlements: [],
      allPlayerNames: Array.from(
        new Set(fallbackGames.flatMap((g) => g.players.map((p) => p.name))),
      ),
    };
  }
}
