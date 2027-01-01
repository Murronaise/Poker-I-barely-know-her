type Ranked = { net: number; cashOut: number };

/** How a night went, in a word or two, if it went either of these ways. Close finishes beat runaways. */
export function sessionStory(winner: Ranked | undefined, runnerUp: Ranked | undefined, share: number): "Photo finish" | "Runaway" | null {
  if (!winner || !runnerUp || winner.net <= 0) return null;
  if (winner.net - runnerUp.net <= Math.max(2, winner.net * 0.1)) return "Photo finish";
  return share >= 0.5 || (runnerUp.net > 0 && winner.net >= runnerUp.net * 3) ? "Runaway" : null;
}

/** The winner's cash-out as a 0 to 1 share of the pot. */
export function winnerShare(cashOut: number | undefined, pot: number): number {
  return cashOut !== undefined && pot > 0 ? Math.min(1, Math.max(0, cashOut / pot)) : 0;
}
