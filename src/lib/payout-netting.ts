// B11: "Pay winners should net off what they owe you."
//
// A winner you owe £30 on one game may still owe you £20 from another. The
// app records money per game as all-or-nothing (a game is either ticked
// settled for a player or it isn't — there is no "half paid"), so netting
// works on WHOLE games only: we pick whole debt-games to cancel against the
// winnings and the host pays just the difference.
//
// Pure and I/O-free so the page, the card and the API route all run the exact
// same rule (the route re-runs it server-side and never trusts the screen).
//
// The rule, in plain English:
//   1. Take the debts oldest first (the caller supplies them in that order).
//   2. Cancel a debt only if the running total cancelled so far plus that
//      debt still fits inside what the winner is owed. A debt that would push
//      past the winnings is skipped (it can't be half-cancelled) and we keep
//      looking at later, smaller ones.
//   3. So the host never ends up paying a negative amount, and every game
//      that's marked settled is settled for its full amount — nothing is left
//      half-recorded.

export type NettingDebt = {
  gameId: string;
  /** Game date label, as shown elsewhere in the app. */
  date: string;
  /** What this player still owes the host on that game, in positive pence. */
  owedPence: number;
};

export type NettingPlan = {
  /** What the host owes the winner across the winning games, before netting. */
  grossPence: number;
  /** Debt games that get cancelled (whole games), in the order they were given. */
  offsets: NettingDebt[];
  /** Debt games that couldn't be cancelled without going past the winnings. */
  skipped: NettingDebt[];
  /** Sum of `offsets`. */
  offsetPence: number;
  /** What the host actually pays: gross − offset. Never negative. */
  netPence: number;
};

export function planPayoutNetting(
  grossPence: number,
  debts: readonly NettingDebt[],
): NettingPlan {
  const offsets: NettingDebt[] = [];
  const skipped: NettingDebt[] = [];
  let offsetPence = 0;
  if (grossPence > 0) {
    for (const d of debts) {
      if (d.owedPence <= 0) continue;
      if (offsetPence + d.owedPence <= grossPence) {
        offsets.push(d);
        offsetPence += d.owedPence;
      } else {
        skipped.push(d);
      }
    }
  } else {
    skipped.push(...debts.filter((d) => d.owedPence > 0));
  }
  return {
    grossPence: Math.max(0, grossPence),
    offsets,
    skipped,
    offsetPence,
    netPence: Math.max(0, grossPence) - offsetPence,
  };
}
