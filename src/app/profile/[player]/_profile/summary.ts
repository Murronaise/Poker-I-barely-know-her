// A player's nights, added up. Newest night first.

import { isLoss, isWin } from "@/lib/win-rule";

export type PlayerNight = {
  id: string;
  date: string;
  buyIn: number;
  cashOut: number;
  food: number;
  /** Poker only: cash-out minus buy-in. Food is settled separately and never folded in. */
  net: number;
  /** Where they finished, and out of how many. */
  place: number;
  of: number;
};

export function addUp(nights: PlayerNight[]) {
  const n = nights.length;
  const biggestWin = n > 0 ? Math.max(...nights.map((s) => s.net)) : 0;
  const biggestLoss = n > 0 ? Math.min(...nights.map((s) => s.net)) : 0;
  const winsCount = nights.filter((s) => isWin(s.net)).length;
  return {
    biggestWin,
    biggestLoss,
    biggestWinNight: nights.find((s) => s.net === biggestWin) ?? null,
    biggestLossNight: nights.find((s) => s.net === biggestLoss) ?? null,
    totalFoodSpend: nights.reduce((sum, s) => sum + s.food, 0),
    totalNet: nights.reduce((sum, s) => sum + s.net, 0),
    winsCount,
    winRatePct: n > 0 ? Math.round((winsCount / n) * 100) : 0,
    avgBuyIn: n > 0 ? nights.reduce((sum, s) => sum + s.buyIn, 0) / n : 0,
  };
}

/** How many they've won or lost in a row: now, and at their longest. */
export function runsOf(nights: PlayerNight[]) {
  // A break-even night is neither a win nor a loss, so it breaks a run (and a
  // run that starts with one doesn't exist).
  let now = 0;
  let winning = true;
  for (const s of nights) {
    const win = isWin(s.net);
    if (!win && !isLoss(s.net)) break;
    if (now === 0) winning = win;
    else if (win !== winning) break;
    now++;
  }
  let longestWin = 0;
  let longestLoss = 0;
  let runWin = 0;
  let runLoss = 0;
  for (const s of [...nights].reverse()) {
    runWin = isWin(s.net) ? runWin + 1 : 0;
    runLoss = isLoss(s.net) ? runLoss + 1 : 0;
    longestWin = Math.max(longestWin, runWin);
    longestLoss = Math.max(longestLoss, runLoss);
  }
  return { now, winning, longestWin, longestLoss };
}
