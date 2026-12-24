// Who squares up with whom for one night. Everybody pays, or is paid by,
// whoever held the money that night. This is the only place it's worked out:
// the ledger, the ticks, the night's own page and Pay winners all ask here.
//
// A night has names written on it once the group has picked somebody else since
// (20270103_groups_settings.sql). Until then it goes by the group's settings.

import { bankerHere, foodPayerHere } from "./groups/settings";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";

type Night = Pick<HistoricalGame, "players" | "guests" | "banker" | "foodPayer">;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const pence = (n: number) => Math.round(n * 100);

/** Who held the money. */
export const bankerOf = (night: Pick<Night, "banker">): string => night.banker ?? bankerHere();

/** Who's owed for the food. If they weren't there, whoever held the money looks after it. */
export function foodPayerOf(night: Night): string {
  const payer = night.foodPayer ?? foodPayerHere();
  return night.players.some((p) => !p.guest && same(p.name, payer)) ? payer : bankerOf(night);
}

/**
 * What the food takes off somebody's winnings, in pence. Below nothing for the
 * person who paid for it: everyone else's shares come back to them.
 */
export function foodOff(night: Night, player: Pick<HistoricalPlayer, "name" | "food">): number {
  if (!same(player.name, foodPayerOf(night))) return pence(player.food);
  return -[...night.players, ...(night.guests ?? [])].filter((p) => !same(p.name, player.name)).reduce((sum, p) => sum + pence(p.food), 0);
}

/**
 * What one player and the banker have between them for the night, in pence:
 * minus when the player owes, plus when they're owed. Null for the banker, and
 * for somebody who wasn't there.
 */
export function nightPence(night: Night, name: string): number | null {
  if (same(name, bankerOf(night))) return null;
  const player = night.players.find((p) => same(p.name, name));
  return player ? pence(player.cashOut - player.buyIn) - foodOff(night, player) : null;
}
