// Typing in a night from before the app (or one nobody recorded). Read and
// checked here, on the server, before anything's saved.

import { gameDateKey, parseGameDate, parseDurationMinutes } from "./format";
import { validateGameWrite, type GamePlayerWrite } from "./games-db";
import { computeGameSettlementAmountPence } from "./settlement-amount";

export type OldNight = {
  id: string;
  /** "2024-03-16", the day it was played in the UK. */
  date: string;
  duration: string;
  blinds: string;
  location: string;
  players: GamePlayerWrite[];
  /** Nobody owes anything from it any more. */
  paidUp: boolean;
};

/** A new night's id. Made once per night typed in, so saving again after bad signal can't add it twice. */
export const oldNightId = (): string => `old-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The night as sent, or what's wrong with it in words for the host. */
export function readOldNight(body: unknown, now: Date): OldNight | { problem: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const id = text(b.id, 40);
  if (!/^old-[a-z0-9]{12}$/.test(id)) return { problem: "That didn't save. Close this and try again." };
  const date = text(b.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !parseGameDate(date) || gameDateKey(date) !== date) return { problem: "Pick the date it was played." };
  if (date > gameDateKey(now)) return { problem: "That date hasn't happened yet." };
  if (date < "1990-01-01") return { problem: "Check the year on that date." };
  const duration = text(b.duration, 30);
  if (duration && parseDurationMinutes(duration) === null) return { problem: 'Write how long as "4h" or "3h 30m", or leave it empty.' };
  if (!Array.isArray(b.players) || b.players.length < 2) return { problem: "A night needs at least two players." };
  if (b.players.length > 30) return { problem: "That's too many players for one night." };
  const players = (b.players as Record<string, unknown>[]).map(
    (p): GamePlayerWrite => ({
      name: text(p?.name, 60),
      buyIn: typeof p?.buyIn === "number" ? p.buyIn : NaN,
      cashOut: typeof p?.cashOut === "number" ? p.cashOut : NaN,
      food: typeof p?.food === "number" ? p.food : 0,
      ...(p?.guest === true ? { guest: true } : {}),
    }),
  );
  try {
    validateGameWrite(players);
  } catch (err) {
    return { problem: err instanceof Error ? err.message : "One of the amounts doesn't look right." };
  }
  if (!players.some((p) => p.buyIn > 0)) return { problem: "Put in what everyone paid." };
  return { id, date, duration, blinds: text(b.blinds, 40), location: text(b.location, 80), players, paidUp: b.paidUp !== false };
}

/** The "paid" ticks for a night that's all settled: everyone who owed something or was owed it. */
export function paidTicks(night: OldNight): { player_key: string; player_name: string; settled_amount_pence: number }[] {
  const game = { players: night.players };
  return night.players.flatMap((p) => {
    const pence = computeGameSettlementAmountPence(game, p.name);
    return pence === null ? [] : [{ player_key: p.name.toLowerCase(), player_name: p.name, settled_amount_pence: pence }];
  });
}
