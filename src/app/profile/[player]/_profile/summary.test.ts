import { describe, expect, it } from "vitest";
import { addUp, runsOf, type PlayerNight } from "./summary";

const nights = (...nets: number[]): PlayerNight[] => nets.map((net, i) => ({ id: String(i), date: "1 May 2026", buyIn: 20, cashOut: 20 + net, food: 5, net, place: 1, of: 4 }));

describe("a player's nights", () => {
  it("adds them up", () => {
    expect(addUp(nights(10, -4, 6))).toMatchObject({ biggestWin: 10, biggestLoss: -4, totalNet: 12, totalFoodSpend: 15, winsCount: 2, winRatePct: 67, avgBuyIn: 20 });
    expect(addUp([])).toMatchObject({ biggestWin: 0, totalNet: 0, winRatePct: 0, avgBuyIn: 0, biggestWinNight: null });
  });

  it("counts runs, and a level night ends one", () => {
    expect(runsOf(nights(5, 5, -1, 5, 5, 5))).toEqual({ now: 2, winning: true, longestWin: 3, longestLoss: 1 });
    expect(runsOf(nights(0, 5))).toMatchObject({ now: 0 });
    expect(runsOf(nights(-1, -2, 0, -3))).toMatchObject({ now: 2, winning: false, longestLoss: 2 });
  });
});
