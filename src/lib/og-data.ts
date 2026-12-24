// Server-side data for the link-preview images. Uses the anon client only:
// games, game_players and players are publicly readable, and the images are
// fetched by chat-app crawlers with no cookies anyway.

import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { fetchSavedGameOrThrow } from "@/lib/games-db";
import { withGuests } from "@/lib/guests";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { fetchAliasMap } from "@/lib/aliases-db";
import { applyAliasesToGames } from "@/lib/player-aliases";
import { isWin } from "@/lib/win-rule";
import type { HistoricalGame } from "@/lib/historical-games";
import { isGameDeletedOrThrow } from "@/lib/soft-delete-db";

export type PlayerRow = { name: string; avatar_url: string | null };

export async function fetchPlayerRows(sb: SupabaseClient = supabase): Promise<PlayerRow[]> {
  try {
    const { data } = await sb.from("players").select("name, avatar_url");
    return (data as PlayerRow[] | null) ?? [];
  } catch {
    return [];
  }
}

/**
 * The game for a share image / poster / link preview. Returns null for a
 * soft-deleted game, and throws if "is it deleted?" can't be read - every
 * caller already treats both as "no image", so a deleted game's names and
 * results are never handed out.
 */
export async function fetchGameForOg(id: string, sb: SupabaseClient = supabase): Promise<HistoricalGame | null> {
  if (await isGameDeletedOrThrow(sb, id)) return null;
  const game = await fetchSavedGameOrThrow(sb, id);
  // This is one game's own picture, so its one-night guests belong on it.
  return game ? withGuests(game) : null;
}

/**
 * Every game, for the share images and recap/profile cards. These are all
 * stats, so admin name merges are applied ("Tobby" and "Toby" are one player).
 * A failed merges read just means no merges: the images are best-effort.
 * A failed games read throws, so no image is built from the seed games.
 */
export async function fetchAllGamesForOg(sb: SupabaseClient = supabase): Promise<HistoricalGame[]> {
  const [games, aliases] = await Promise.all([
    fetchEffectiveGamesOrThrow(sb),
    fetchAliasMap(sb),
  ]);
  return applyAliasesToGames(games, aliases);
}

export type PlayerAgg = {
  name: string;
  games: number;
  net: number;
  wins: number;
  best: number;
};

/** Per-player totals over a set of games. Net = cash-out − buy-in (no food). */
export function aggregatePlayers(games: HistoricalGame[]): PlayerAgg[] {
  const map = new Map<string, PlayerAgg>();
  for (const g of games) {
    for (const p of g.players) {
      const net = p.cashOut - p.buyIn;
      const key = p.name.toLowerCase();
      let a = map.get(key);
      if (!a) {
        a = { name: p.name, games: 0, net: 0, wins: 0, best: -Infinity };
        map.set(key, a);
      }
      a.games += 1;
      a.net += net;
      if (isWin(net)) a.wins += 1; // the shared win rule: strictly above £0
      if (net > a.best) a.best = net;
    }
  }
  return [...map.values()];
}

/** /profile/<slug> → display name, the same way the profile page does it. */
export function playerNameFromSlug(slug: string): string {
  let s = slug;
  try {
    s = decodeURIComponent(slug);
  } catch {
    // keep raw slug
  }
  return s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}
