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
// shows to everyone. The one thing it asks the server for is which logins have
// never been used, to leave them out of `directory`.

import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { HistoricalGame } from "./historical-games";
import { fetchSavedGamesOrThrow } from "./games-db";
import { getEffectiveHistoricalGamesWith } from "./game-store";
import { SHARED_DATA_TAG } from "./shared-data-tag";
import { aliasMapFromRows, applyAliasesToGames, applyAliasesToPointsNights } from "./player-aliases";
import { taglineMapFromRows } from "./player-tagline";
import { createSupabaseServiceClient } from "./supabase/service";
import { unusedLogins } from "./unused-logins";
import { readAll } from "./read-all";
import type { PointsNight } from "./points-night";
import { fetchPointsNights } from "./points-nights-db";

export { SHARED_DATA_TAG };

/** Backstop refresh for edits made outside the app. Keep in step with the
 *  `revalidate` exported by the pages that use this. */
export const SAFETY_REVALIDATE_SECONDS = 300;

export type DirectoryEntry = { userId: string; playerName: string };

export type SharedData = {
  /** Effective games, newest first (same as fetchEffectiveGames), with names
   *  exactly as written on the night. Use for money screens (settlements,
   *  who-paid-whom, the per-game page). */
  games: HistoricalGame[];
  /** The same games with admin name merges applied ("Tobby" -> "Toby"), for
   *  every stats screen: leaderboards, seasons, awards, profiles, recaps. */
  statGames: HistoricalGame[];
  /** Nights played for points, newest first, with name merges applied. They're
   *  never in `games`, because no money changed hands. */
  pointsNights: PointsNight[];
  /** Name merges as [lowercase alias, canonical name] pairs. */
  aliasPairs: [string, string][];
  /** players.name -> avatar_url, only players with a picture. */
  avatarMap: Record<string, string>;
  /** players.name -> tagline, only players who have one. Always empty while
   *  the tagline migration isn't applied (see taglinesAvailable). */
  taglineMap: Record<string, string>;
  /** False until players.tagline exists in the database; the tagline editor
   *  stays hidden until then. */
  taglinesAvailable: boolean;
  /** Everyone who's on the app, newest first, capped at 500. A login nobody's
   *  got into yet doesn't count (see unused-logins.ts). */
  directory: DirectoryEntry[];
  /** [game_id, player_key, signed pence covered] per paid tick (see
   *  settlementsByGame in ledger.ts). */
  settlements: [string, string, number | null][];
  /** Every known player name (players table + registered accounts + anyone who
   *  has appeared in a game), for resolving a profile-page slug back to the
   *  real stored name. */
  allPlayerNames: string[];
};

export function anonClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

/** Never fails: a build without the server key just counts every login as used. */
async function neverUsed(): Promise<ReadonlySet<string>> {
  try {
    return await unusedLogins(createSupabaseServiceClient());
  } catch {
    return new Set();
  }
}

// Throws on any read error so a failed read is never cached.
async function loadSharedData(): Promise<SharedData> {
  const sb = anonClient();
  const [saved, deleted, players, directory, settlements, aliasRows, taglines, unused, pointsNights] = await Promise.all([
    fetchSavedGamesOrThrow(sb),
    sb.from("deleted_games").select("game_id"),
    sb.from("players").select("name, avatar_url"),
    sb
      .from("user_directory")
      .select("user_id, player_name")
      .order("created_at", { ascending: false })
      .limit(500),
    readAll<{ game_id: string; player_key: string; settled_amount_pence: number | null }>((from, to) =>
      sb.from("game_settlements").select("game_id, player_key, settled_amount_pence").order("game_id").order("player_key").range(from, to),
    ),
    sb.from("player_aliases").select("alias_lower, canonical_name"),
    // Taglines are read on their own so a missing column (migration not yet
    // applied) can never fail the rest of the shared data. Errors are ignored.
    sb.from("players").select("name, tagline"),
    neverUsed(),
    fetchPointsNights(sb),
  ]);
  // A failed merges read must fail the whole load (and so never be cached):
  // caching "no merges" would split merged players apart for five minutes.
  for (const r of [deleted, players, directory, settlements, aliasRows]) {
    if (r.error) throw r.error;
  }

  const deletedIds = new Set(
    (deleted.data ?? []).map((r: { game_id: string }) => r.game_id),
  );
  const avatarMap: Record<string, string> = {};
  (players.data ?? []).forEach((p: { name: string; avatar_url: string | null }) => {
    if (p.avatar_url) avatarMap[p.name] = p.avatar_url;
  });
  const taglinesAvailable = !taglines.error;
  const taglineMap = taglinesAvailable
    ? taglineMapFromRows((taglines.data ?? []) as { name: string; tagline: string | null }[])
    : {};

  const games = getEffectiveHistoricalGamesWith(deletedIds, saved);
  const aliases = aliasMapFromRows(
    (aliasRows.data ?? []) as { alias_lower: string; canonical_name: string }[],
  );
  const statGames = applyAliasesToGames(games, aliases);
  const directoryEntries: DirectoryEntry[] = (directory.data ?? [])
    .filter((r: { user_id: string | null; player_name: string | null }) => r.user_id && r.player_name && !unused.has(r.user_id))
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
  pointsNights.forEach((n) => n.players.forEach((p) => !p.guest && allPlayerNamesSet.add(p.name)));
  // Merged names resolve to the canonical player, so a profile link for the
  // canonical name always finds them.
  aliases.forEach((canonical) => allPlayerNamesSet.add(canonical));

  return {
    games,
    statGames,
    pointsNights: applyAliasesToPointsNights(pointsNights, aliases),
    aliasPairs: [...aliases.entries()],
    avatarMap,
    taglineMap,
    taglinesAvailable,
    directory: directoryEntries,
    settlements: (settlements.data ?? []).map(
      (r) =>
        [r.game_id, r.player_key, r.settled_amount_pence] as [string, string, number | null],
    ),
    allPlayerNames: Array.from(allPlayerNamesSet),
  };
}

// Bump the key whenever SharedData changes shape, so an entry cached in the old
// one is never served (v5: points nights).
const getCachedSharedData = unstable_cache(loadSharedData, ["shared-data-v5"], {
  tags: [SHARED_DATA_TAG],
  revalidate: SAFETY_REVALIDATE_SECONDS,
});

/**
 * The shared data, from the server cache when warm.
 *
 * THROWS if Supabase can't be read. It used to fall back to the 6 built-in
 * seed games, which made leaderboards, stats and profiles look plausible but
 * wrong. A thrown error is never cached (unstable_cache and the page's
 * revalidate both skip failures), so the next request tries again, and the
 * route's error boundary (src/app/error.tsx) shows "Couldn't load, tap to
 * retry".
 */
export async function getSharedData(): Promise<SharedData> {
  try {
    return await getCachedSharedData();
  } catch (err) {
    console.error("[shared-data] database read failed:", err);
    throw new Error("Couldn't load the latest games from the database.");
  }
}
