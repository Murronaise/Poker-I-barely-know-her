import type { PlayerState } from "./types";

export type RowStatus = "playing" | "busted" | "cashed-out";

/**
 * Where a player's row stands on the live table.
 *
 * While the host is still typing into the Cash Out box (`editingCashOut`)
 * the player is still "playing": every keystroke already updates the number
 * in state, so without this the very first digit would flip the row into its
 * settled look (greyed, red Undo button) and, on phones, remove the input
 * from under the host's thumb mid-typing (BUG7). The row settles when the box
 * loses focus. Only a committed cash-out of exactly £0 is a bust.
 */
export function rowStatus(p: Pick<PlayerState, "cashOut">, editingCashOut: boolean): RowStatus {
  if (p.cashOut === null || editingCashOut) return "playing";
  return p.cashOut === 0 ? "busted" : "cashed-out";
}

/** The next player still in after `name`, in table order. Null at the end. */
export function nextPlaying(players: Pick<PlayerState, "name" | "cashOut">[], name: string): string | null {
  const after = players.slice(players.findIndex((p) => p.name === name) + 1);
  return after.find((p) => p.cashOut === null)?.name ?? null;
}

/** Event-log wording for the Undo button on a settled row: a "bust" only if it really was one. */
export function undoCashOutLabel(name: string, cashOutBeforeUndo: number | null): string {
  return cashOutBeforeUndo === 0 ? `${name} bust undone` : `${name} cash-out undone`;
}
