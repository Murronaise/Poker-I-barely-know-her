// Who won a night that's just ended, for the big screen and the phones that
// were watching it. Money or points.

import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchSavedGameOrThrow } from "./games-db";
import { withGuests } from "./guests";
import type { HistoricalGame } from "./historical-games";
import { formatMoney } from "./money";
import { chipCount, placings, type PointsNight } from "./points-night";
import { fetchPointsNight } from "./points-nights-db";

export type NightResult = {
  /** One name, or more if they tied. */
  winners: string[];
  /** "+£48.79", "5 points", with "each" after a tie. */
  won: string;
  /** The night's own page. */
  href: string;
};

const each = (amount: string, winners: string[]) => (winners.length > 1 ? `${amount} each` : amount);

/** Null when nobody finished ahead. */
export function resultOfGame(game: HistoricalGame): NightResult | null {
  const nets = withGuests(game).players.map((p) => ({ name: p.name, pence: Math.round((p.cashOut - p.buyIn) * 100) }));
  const best = Math.max(0, ...nets.map((p) => p.pence));
  if (best === 0) return null;
  const winners = nets.filter((p) => p.pence === best).map((p) => p.name);
  return { winners, won: each(formatMoney(best / 100, { signed: true }), winners), href: `/games/history/${game.id}` };
}

export function resultOfPointsNight(night: PointsNight): NightResult | null {
  const top = placings(night.players, night.startingChips).filter((p) => p.place === 1);
  if (top.length === 0) return null;
  const winners = top.map((p) => p.name);
  const { points, chips } = top[0];
  // A guest has no points, so it's their chips.
  const amount = points === null ? `${chipCount(chips)} chips` : `${points} ${points === 1 ? "point" : "points"}`;
  return { winners, won: each(amount, winners), href: `/games/points/${night.id}` };
}

export async function fetchNightResult(sb: SupabaseClient, id: string): Promise<NightResult | null> {
  const game = await fetchSavedGameOrThrow(sb, id);
  if (game) return resultOfGame(game);
  const night = await fetchPointsNight(sb, id);
  return night && resultOfPointsNight(night);
}

/** "Kai", "Kai and Toby", "Kai, Toby and Harry". */
export const nameList = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** "Kai won the night", "Kai and Toby shared it". */
export const wonWords = (names: readonly string[]): string =>
  `${nameList(names)} ${names.length > 1 ? "shared it" : "won the night"}`;
