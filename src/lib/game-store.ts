// Assembles the list of games every page renders: Supabase-saved games
// (`games` / `game_players`) merged over the hardcoded seed in
// historical-games.ts, minus soft-deleted ids, with every game normalised to
// one display shape ("1 May 2026", "4h 00m", ISO `playedAt`) and sorted
// newest first by real date.
//
// Safe to import from server code: localStorage overlays and the module
// cache are only used in the browser. On the server a module-level cache
// would be shared by every request for the life of the instance (stale
// leaderboards after a new game), so server callers always fetch fresh.

import { historicalGames, type HistoricalGame } from "./historical-games";
import { getDeletedGameIds, getGamePatch } from "./local-store";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchDeletedGameIdsOrThrow } from "./soft-delete-db";
import { fetchSavedGamesOrThrow } from "./games-db";
import { formatDuration, formatGameDate, gameDateKey } from "./format";

const isBrowser = (): boolean => typeof window !== "undefined";

let cachedEffectiveGames: HistoricalGame[] | null = null;
let cachedAt = 0;
/** Somebody else may have saved a night since. The app can stay open for days, so don't trust it for long. */
const CACHE_MS = 60_000;
let activeFetchPromise: Promise<HistoricalGame[]> | null = null;

export function clearGameStoreCache(): void {
  cachedEffectiveGames = null;
  activeFetchPromise = null;
}

/**
 * True once the authoritative Supabase-backed games have been fetched at
 * least once this session (the module cache is warm). Pages use this to
 * decide their initial render: when warm, seed synchronously from the cache
 * and skip the loading skeleton; when cold, seed empty and show a skeleton
 * until the fetch resolves — so the first paint never shows stale seed data.
 *
 * Always returns false on the server, which keeps SSR and the cold client
 * render identical (empty + skeleton) and avoids hydration mismatches.
 */
export function hasGameStoreCache(): boolean {
  return isBrowser() && cachedEffectiveGames !== null;
}

/**
 * Warm the module cache from a page that computed its effective games
 * inline (via `getEffectiveHistoricalGamesWith`) rather than through
 * `fetchEffectiveGames`. Keeps the cache coherent so navigating to another
 * data page renders instantly from the cache instead of flashing a skeleton.
 */
export function setGameStoreCache(games: HistoricalGame[]): void {
  if (!isBrowser() || games === cachedEffectiveGames) return;
  cachedEffectiveGames = games;
  cachedAt = Date.now();
}

/**
 * One display shape for a game, whatever its source: `date` "1 May 2026",
 * `duration` "4h 00m", and `playedAt` (ISO) to sort by. Pure, idempotent and
 * server-safe, so code that reads a single game outside this module (e.g.
 * `fetchSavedGame` on the history detail page) can pass it through here.
 */
export function normalizeGame(game: HistoricalGame): HistoricalGame {
  // Prefer the label people typed and see; fall back to the timestamp, then
  // a date-shaped id (the seed's ids are "YYYY-MM-DD").
  const dateSource = [game.date, game.playedAt, game.id].find(
    (v) => gameDateKey(v) !== "",
  );
  return {
    ...game,
    date: dateSource ? formatGameDate(dateSource) : game.date,
    duration: formatDuration(game.duration),
    playedAt: game.playedAt ?? (dateSource ? gameDateKey(dateSource) : undefined),
  };
}

/**
 * Sort comparator: most recent game first, by real date — never by the
 * display string or the id (DB ids are random base36, so they don't sort
 * chronologically). For oldest-first, reverse the result.
 */
export function compareGamesNewestFirst(a: HistoricalGame, b: HistoricalGame): number {
  const ka = gameDateKey(a.playedAt ?? a.date);
  const kb = gameDateKey(b.playedAt ?? b.date);
  if (ka !== kb) return ka < kb ? 1 : -1;
  // Same calendar day: use the full timestamp when both have one,
  // otherwise keep the incoming order (Array#sort is stable).
  const ta = Date.parse(a.playedAt ?? "");
  const tb = Date.parse(b.playedAt ?? "");
  return Number.isFinite(ta) && Number.isFinite(tb) ? tb - ta : 0;
}

function finalizeGames(games: HistoricalGame[]): HistoricalGame[] {
  return games.map(normalizeGame).sort(compareGamesNewestFirst);
}

// Legacy per-browser edits to seed games, from before edits were written to
// the `games` table. Only reachable for seed games with no DB row.
function applyLocalPatch(g: HistoricalGame): HistoricalGame {
  const patch = isBrowser() ? getGamePatch(g.id) : null;
  if (!patch) return g;
  return {
    ...g,
    date: (patch.date as string) ?? g.date,
    duration: (patch.duration as string) ?? g.duration,
    location: (patch.location as string) ?? g.location,
    totalPot: (patch.totalPot as number) ?? g.totalPot,
    blinds: (patch.blinds as string) ?? g.blinds,
  };
}

/**
 * Synchronous version — uses localStorage overlays only. Kept for the
 * places that need a non-async value (initial render before Supabase
 * resolves). Components that can `await` should prefer
 * `fetchEffectiveGames()`.
 */
export function getEffectiveHistoricalGames(hydrating = false): HistoricalGame[] {
  // The first draw has to match what the server sent, so nothing off this phone yet.
  if (hydrating || !isBrowser()) return finalizeGames(historicalGames);
  if (cachedEffectiveGames) return cachedEffectiveGames;
  return getEffectiveHistoricalGamesWith(getDeletedGameIds());
}

/**
 * Merge DB-saved games (from `fetchSavedGames`) over the hardcoded seed and
 * drop deleted ids. A saved row wins over the seed game with the same id,
 * so once supabase/migrations/seed_historical_games.sql is applied every
 * seed game is served from the DB and the seed is only a fallback.
 */
export function getEffectiveHistoricalGamesWith(
  deleted: Set<string>,
  saved: HistoricalGame[] = [],
): HistoricalGame[] {
  const savedFiltered = saved.filter((g) => !deleted.has(g.id));
  const savedIds = new Set(savedFiltered.map((g) => g.id));
  const seed = historicalGames
    .filter((g) => !deleted.has(g.id) && !savedIds.has(g.id))
    .map(applyLocalPatch);
  return finalizeGames([...savedFiltered, ...seed]);
}

/**
 * Strict version of `fetchEffectiveGames`: if either database read fails
 * (games or deleted ids) it throws, so the caller can show "Couldn't load,
 * tap to retry" instead of numbers built from the 6 built-in seed games. A
 * failed load is never cached.
 */
export async function fetchEffectiveGamesOrThrow(
  supabase: SupabaseClient,
  forceRefresh = false,
): Promise<HistoricalGame[]> {
  const browser = isBrowser();
  if (browser && !forceRefresh) {
    if (cachedEffectiveGames && Date.now() - cachedAt < CACHE_MS) return cachedEffectiveGames;
    if (activeFetchPromise) return activeFetchPromise;
  }

  const load = async (): Promise<HistoricalGame[]> => {
    const [remoteDeleted, savedGames] = await Promise.all([
      fetchDeletedGameIdsOrThrow(supabase),
      fetchSavedGamesOrThrow(supabase),
    ]);
    const deleted = new Set<string>([
      ...remoteDeleted,
      ...(browser ? getDeletedGameIds() : []),
    ]);
    const result = getEffectiveHistoricalGamesWith(deleted, savedGames);
    // Only a fully successful load is cached for the session.
    if (browser) {
      cachedEffectiveGames = result;
      cachedAt = Date.now();
    }
    return result;
  };

  // Server: no shared state between requests - just fetch.
  if (!browser) return load();

  const promise = load().finally(() => {
    if (activeFetchPromise === promise) activeFetchPromise = null;
  });
  activeFetchPromise = promise;
  return promise;
}

/**
 * Fail-soft version for screens that are not about money: on a failed read it
 * logs and returns the built-in seed games, and does NOT cache that
 * degraded list (so the next call tries the database again). Screens that
 * show balances or send anything should use `fetchEffectiveGamesOrThrow`.
 */
export async function fetchEffectiveGames(
  supabase: SupabaseClient,
  forceRefresh = false,
): Promise<HistoricalGame[]> {
  try {
    return await fetchEffectiveGamesOrThrow(supabase, forceRefresh);
  } catch (error) {
    console.error("Error fetching effective games:", error);
    return getEffectiveHistoricalGames();
  }
}
