import { describe, expect, it } from "vitest";
import { joinLiveGames, same } from "./live-game-join";
import type { LiveGameSnapshot } from "./live-game-store";

type Event = LiveGameSnapshot["events"][number];
const start: Event = { id: 0, type: "start", label: "Game started", ts: "2026-12-24T19:30:00.000Z" };
const base: LiveGameSnapshot = {
  v: 3,
  updatedAt: 1000,
  players: ["Kai", "Harry", "Jake"].map((name) => ({ name, buyIn: 25, foodSpend: 0, cashOut: null })),
  events: [start],
  timer: { maxTime: 1200, timeLeft: 1200, isRunning: false, endsAt: null, remainingMs: 1_200_000 },
  blinds: { smallBlind: 0.1, bigBlind: 0.2, blindLevel: 1 },
};
const event = (id: number, type: Event["type"], player: string, minute: number, more: Partial<Event> = {}): Event => ({
  id, type, player, label: `${player} ${type}`, ts: `2026-12-24T20:${minute}:00.000Z`, ...more,
});
/** The table after one person changes and it's put in the log. */
const after = (name: string, change: object, ...events: Event[]): LiveGameSnapshot => ({
  ...base,
  updatedAt: 2000,
  players: base.players.map((p) => (p.name === name ? { ...p, ...change } : p)),
  events: [...events, ...base.events],
});
const inFor = (s: LiveGameSnapshot | null) => s?.players.map((p) => `${p.name} ${p.buyIn}`);

describe("joinLiveGames", () => {
  const mine = after("Harry", { buyIn: 50 }, event(1, "rebuy", "Harry", 10, { amount: 25 }));

  it("keeps a rebuy from each phone, for two different people", () => {
    const joined = joinLiveGames(base, mine, after("Jake", { buyIn: 50 }, event(1, "rebuy", "Jake", 11, { amount: 25 })), 3000);
    expect(inFor(joined)).toEqual(["Kai 25", "Harry 50", "Jake 50"]);
    expect(joined?.events.map((e) => [e.id, e.player])).toEqual([[2, "Jake"], [1, "Harry"], [0, undefined]]);
    expect(joined?.updatedAt).toBe(3000);
  });

  it("won't guess when both phones changed the same person, even to the same amount", () => {
    expect(joinLiveGames(base, mine, after("Harry", { buyIn: 50 }, event(1, "rebuy", "Harry", 12)))).toBeNull();
    expect(joinLiveGames(base, mine, after("Harry", { cashOut: 0 }, event(1, "bust", "Harry", 12)))).toBeNull();
    // Changed by hand, with nothing in the log.
    expect(joinLiveGames(base, after("Kai", { foodSpend: 4 }), after("Kai", { foodSpend: 6 }))).toBeNull();
    expect(joinLiveGames(base, after("Kai", { buyIn: 50 }), after("Kai", { cashOut: 10 }))).toBeNull();
  });

  it("doesn't count this phone's own rebuy twice when the save's reply was lost", () => {
    const joined = joinLiveGames(base, mine, { ...mine, players: mine.players });
    expect(inFor(joined)).toEqual(["Kai 25", "Harry 50", "Jake 25"]);
    expect(joined?.events).toHaveLength(2);
  });

  it("keeps a new player, and lets one go only if the other phone left them alone", () => {
    const nia = { name: "Nia", buyIn: 25, foodSpend: 0, cashOut: null };
    expect(inFor(joinLiveGames(base, mine, { ...base, players: [...base.players, nia] }))).toContain("Nia 25");
    const without = (name: string) => ({ ...base, players: base.players.filter((p) => p.name !== name) });
    expect(inFor(joinLiveGames(base, mine, without("Kai")))).toEqual(["Harry 50", "Jake 25"]);
    expect(joinLiveGames(base, mine, without("Harry"))).toBeNull();
  });

  it("follows the other phone's clock and blinds unless this one moved them", () => {
    const theirs = { ...base, blinds: { smallBlind: 0.2, bigBlind: 0.4, blindLevel: 2 }, timer: { ...base.timer, isRunning: true, endsAt: 9e12 } };
    expect(joinLiveGames(base, mine, theirs)?.blinds.blindLevel).toBe(2);
    expect(joinLiveGames(base, { ...mine, blinds: { ...base.blinds, blindLevel: 3 } }, theirs)?.blinds.blindLevel).toBe(3);
    // Seconds ticking on a running clock aren't a change.
    const running = { ...base, timer: theirs.timer };
    const ticked = { ...mine, timer: { ...theirs.timer, timeLeft: 900, remainingMs: 900_000 } };
    expect(joinLiveGames(running, ticked, { ...running, blinds: theirs.blinds })?.blinds.blindLevel).toBe(2);
  });

  it("moves an undo's link along with the rebuy it undoes", () => {
    const theirs = after("Jake", {}, event(2, "undo", "Jake", 13, { reverts: 1 }), event(1, "rebuy", "Jake", 12));
    const [undo, rebuy] = joinLiveGames(base, mine, theirs)!.events;
    expect([undo.type, undo.reverts, rebuy.id]).toEqual(["undo", 2, 2]);
  });

  it("leaves points nights, and a log that's lost its past, for the host to choose", () => {
    const points = { chips: 10000 } as unknown as LiveGameSnapshot["points"];
    expect(joinLiveGames({ ...base, points }, mine, base)).toBeNull();
    expect(joinLiveGames(base, mine, { ...base, events: [] })).toBeNull();
  });

  it("compares contents, not the order the database gives them back in", () => {
    expect(same({ a: 1, b: { c: 2, d: undefined } }, { b: { c: 2 }, a: 1 })).toBe(true);
    expect(same([1, 2], [2, 1])).toBe(false);
  });
});
