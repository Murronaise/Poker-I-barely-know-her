import { describe, expect, it } from "vitest";
import { summarizeLiveGameDiff } from "./live-game-diff";
import type { LiveGameSnapshot } from "./live-game-store";

function snapshot(players: LiveGameSnapshot["players"]): LiveGameSnapshot {
  return {
    v: 3,
    players,
    events: [],
    timer: { maxTime: 1200, timeLeft: 1200, isRunning: false },
    blinds: { smallBlind: 1, bigBlind: 2, blindLevel: 1 },
  };
}

describe("summarizeLiveGameDiff", () => {
  it("reports nothing when both snapshots match", () => {
    const a = snapshot([{ name: "Sam", buyIn: 20, foodSpend: 0, cashOut: null }]);
    const b = snapshot([{ name: "Sam", buyIn: 20, foodSpend: 0, cashOut: null }]);
    expect(summarizeLiveGameDiff(a, b)).toEqual([]);
  });

  it("reports a buy-in difference for a matched (case-insensitive) player", () => {
    const local = snapshot([{ name: "Sam", buyIn: 30, foodSpend: 0, cashOut: null }]);
    const remote = snapshot([{ name: "sam", buyIn: 20, foodSpend: 0, cashOut: null }]);
    const diff = summarizeLiveGameDiff(local, remote);
    expect(diff).toHaveLength(1);
    expect(diff[0].player).toBe("Sam");
    expect(diff[0].detail).toContain("buy-in");
    expect(diff[0].detail).toContain("£30");
    expect(diff[0].detail).toContain("£20");
  });

  it("reports a cash-out difference, including 'still playing' for null", () => {
    const local = snapshot([{ name: "Kai", buyIn: 20, foodSpend: 0, cashOut: null }]);
    const remote = snapshot([{ name: "Kai", buyIn: 20, foodSpend: 0, cashOut: 35 }]);
    const diff = summarizeLiveGameDiff(local, remote);
    expect(diff).toHaveLength(1);
    expect(diff[0].detail).toContain("still playing");
    expect(diff[0].detail).toContain("£35");
  });

  it("reports a player present on only one side", () => {
    const local = snapshot([{ name: "Sam", buyIn: 20, foodSpend: 0, cashOut: null }]);
    const remote = snapshot([
      { name: "Sam", buyIn: 20, foodSpend: 0, cashOut: null },
      { name: "Jake", buyIn: 20, foodSpend: 0, cashOut: null },
    ]);
    const diff = summarizeLiveGameDiff(local, remote);
    expect(diff).toEqual([{ player: "Jake", detail: "only on the other device" }]);
  });

  it("combines buy-in and cash-out differences for one player in a single line", () => {
    const local = snapshot([{ name: "Sam", buyIn: 20, foodSpend: 0, cashOut: null }]);
    const remote = snapshot([{ name: "Sam", buyIn: 25, foodSpend: 0, cashOut: 10 }]);
    const diff = summarizeLiveGameDiff(local, remote);
    expect(diff).toHaveLength(1);
    expect(diff[0].detail).toContain("buy-in");
    expect(diff[0].detail).toContain("cash-out");
  });
});
