// The sums behind End Game's count-up (CountUpSheet.tsx), kept apart from the
// screen so they can be tested. End Game itself uses the same `state`, so the
// sheet and the final check can never disagree.
//
// Whole pence, because the database refuses a save unless buy-ins and cash-outs
// match to the penny. Food isn't part of the pot, so it isn't counted here.

import { formatMoneyPence } from "@/lib/money";
import type { PlayerState } from "./types";

type Row = Pick<PlayerState, "name" | "buyIn" | "cashOut">;

export type CountUpState =
  /** Somebody has no cash-out yet, and what's counted so far fits in the pot. */
  | "counting"
  /** More has been counted than was bought in. */
  | "over"
  /** Everybody is in, but it comes to less than the pot. */
  | "short"
  /** Everybody is in and it matches to the penny. */
  | "balanced";

export type CountUp = {
  potPence: number;
  countedPence: number;
  /** Pot minus counted. Below zero when too much has been counted. */
  leftPence: number;
  /** Players with no cash-out yet, in table order. A bust (£0) isn't blank. */
  blanks: string[];
  state: CountUpState;
  /** With exactly one player left: what their stack should come to. */
  lastOne: { name: string; pence: number } | null;
};

export function countUp(players: readonly Row[]): CountUp {
  const potPence = Math.round(players.reduce((sum, p) => sum + p.buyIn, 0) * 100);
  const countedPence = Math.round(players.reduce((sum, p) => sum + (p.cashOut ?? 0), 0) * 100);
  const leftPence = potPence - countedPence;
  const blanks = players.filter((p) => p.cashOut === null).map((p) => p.name);
  const state: CountUpState =
    leftPence < 0 ? "over" : blanks.length > 0 ? "counting" : leftPence > 0 ? "short" : "balanced";
  return {
    potPence,
    countedPence,
    leftPence,
    blanks,
    state,
    lastOne: blanks.length === 1 && leftPence >= 0 ? { name: blanks[0], pence: leftPence } : null,
  };
}

/** The headline and the line under it. */
export function countUpText(c: CountUp): { title: string; detail: string } {
  const gap = formatMoneyPence(Math.abs(c.leftPence));
  switch (c.state) {
    case "balanced":
      return { title: `All ${formatMoneyPence(c.potPence)} counted`, detail: "Every chip is accounted for." };
    case "over":
      return { title: `${gap} too much`, detail: "Check the last few you typed." };
    case "short":
      return { title: `${gap} missing`, detail: "Everyone's in, so one of these is wrong." };
    default:
      return { title: `${gap} still to count`, detail: `out of ${formatMoneyPence(c.potPence)}` };
  }
}

/** Still to count first, then those already out, then busts. Table order within each. */
export function countUpOrder(players: readonly Row[]): string[] {
  const rank = (p: Row) => (p.cashOut === null ? 0 : p.cashOut > 0 ? 1 : 2);
  return [...players].sort((a, b) => rank(a) - rank(b)).map((p) => p.name);
}

/** The next empty box after this player's, going back round to the top. Null when there isn't another. */
export function nextBlank(order: readonly string[], blanks: readonly string[], after: string): string | null {
  const start = order.indexOf(after);
  for (let i = 1; i < order.length; i++) {
    const name = order[(start + i) % order.length];
    if (name !== after && blanks.includes(name)) return name;
  }
  return null;
}
