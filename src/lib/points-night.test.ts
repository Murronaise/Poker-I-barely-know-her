import { describe, expect, it } from "vitest";
import {
  anotherStack, blindsFor, chipsInPlay, finishPoints, isOut, parsePoints, placings, pointsNightFromRow, putBack, putOut,
  stackFromParam, startPoints, stillPlaying, takeStackBack, whyNotSaved, likelyFinish, pointsRecord, withoutPlayer, nightsInOrder, pointsYear, type PointsNight } from "./points-night";

const names = ["Ann", "Bob", "Cat", "Dan"];

describe("a points night", () => {
  it("deals everyone the same, 50 big blinds deep", () => {
    const s = startPoints(1000, names);
    expect(chipsInPlay(s, names)).toBe(4000);
    expect(blindsFor(1000)).toEqual({ sb: 10, bb: 20 });
    expect(blindsFor(2500)).toEqual({ sb: 25, bb: 50 });
  });

  it("places people by chips, then by who lasted longer", () => {
    const s = putOut(putOut(startPoints(1000, names), "Dan"), "Bob");
    expect(stillPlaying(s, names)).toEqual(["Ann", "Cat"]);
    const end = placings(finishPoints(s, names.map((name) => ({ name })), { Ann: 1500, Cat: 2500 }), 1000);
    expect(end.map((p) => [p.name, p.place, p.points])).toEqual([["Cat", 1, 4], ["Ann", 2, 3], ["Bob", 3, 2], ["Dan", 4, 1]]);
  });

  it("counts an extra stack against you", () => {
    let s = anotherStack(putOut(startPoints(1000, names), "Ann"), "Ann");
    expect(isOut(s, "Ann")).toBe(false);
    expect(chipsInPlay(s, names)).toBe(5000);
    const players = finishPoints(s, names.map((name) => ({ name })), { Ann: 2100, Bob: 1500, Cat: 900, Dan: 500 });
    expect(whyNotSaved(players, 1000)).toBeNull();
    expect(placings(players, 1000).map((p) => p.name)).toEqual(["Bob", "Ann", "Cat", "Dan"]);
    s = takeStackBack(s, "Ann", 1);
    expect(isOut(s, "Ann")).toBe(true);
    expect(chipsInPlay(putBack(s, "Ann"), names)).toBe(4000);
  });

  it("shares a place when level, and nobody beats someone level", () => {
    const level = placings([{ name: "Ann", stacks: 1, chips: 1000 }, { name: "Bob", stacks: 1, chips: 1000 }], 1000);
    expect(level.map((p) => [p.place, p.points])).toEqual([[1, 1], [1, 1]]);
  });

  it("leaves guests out of the league", () => {
    const end = placings([{ name: "Gus", stacks: 1, chips: 1500, guest: true }, { name: "Ann", stacks: 1, chips: 900 }, { name: "Bob", stacks: 1, chips: 600 }], 1000);
    expect(end.map((p) => p.points)).toEqual([null, 2, 1]);
  });

  it("won't save chips that don't add up", () => {
    expect(whyNotSaved([{ name: "Ann", stacks: 1, chips: 1500 }, { name: "Bob", stacks: 1, chips: 600 }], 1000)).toBe("The chips are 100 over.");
    expect(whyNotSaved([{ name: "Ann", stacks: 1, chips: 2000 }, { name: "ann ", stacks: 1, chips: 0 }], 1000)).toMatch(/name/);
    expect(whyNotSaved([{ name: "Ann", stacks: 1, chips: 1000 }], 1000)).toMatch(/two/);
  });

  it("reads back what it wrote, and nothing that's broken", () => {
    const s = putOut(startPoints(1000, names), "Bob");
    expect(parsePoints(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const bad of [null, {}, { chips: 0, seats: {} }, { chips: 1000, seats: [] }, { chips: 1000, seats: { Ann: { stacks: 0 } } }]) expect(parsePoints(bad)).toBeNull();
    expect(stackFromParam("2500")).toBe(2500);
    for (const bad of [null, "", "0", "-5", "1e3", "99999999"]) expect(stackFromParam(bad)).toBeNull();
    const row = { id: "x", played_at: "2026-12-26T20:00:00Z", minutes: 90, location: "Home", starting_chips: 1000, players: [{ name: "Ann", stacks: 1, chips: 2000 }, { name: "Bob", stacks: 1, chips: 0, out: 1 }] };
    expect(pointsNightFromRow(row)?.players).toHaveLength(2);
    expect(pointsNightFromRow({ ...row, players: [{ name: "Ann" }] })).toBeNull();
  });
});

describe("somebody added by mistake", () => {
  it("takes them and their chips away", () => {
    const s = withoutPlayer(anotherStack(startPoints(1000, ["Ann", "Bob", "Cat"]), "Cat"), "Cat");
    expect(s.seats).toEqual({ Ann: { stacks: 1 }, Bob: { stacks: 1 } });
    expect(chipsInPlay(s, ["Ann", "Bob"])).toBe(2000);
  });
});

describe("a player's record", () => {
  const night = (chips: number[]) => ({ id: "n", playedAt: "2026-12-26T19:30:00Z", minutes: 60, location: "", startingChips: 100, players: names.slice(0, chips.length).map((name, i) => ({ name, stacks: 1, chips: chips[i], ...(name === "Cat" ? { guest: true } : {}) })) });
  it("adds up every night they were in, and leaves guests out", () => {
    const nights = [night([200, 0, 100]), night([50, 150])];
    expect(pointsRecord(nights, "ann")).toEqual({ played: 2, won: 1, points: 3 });
    expect(pointsRecord(nights, "Cat")).toBeNull();
    expect(pointsRecord([], "Ann")).toBeNull();
  });
});

describe("when it'll be done", () => {
  const at = Date.parse("2026-12-26T20:03:00Z");
  it("counts the levels until the blinds are big", () => {
    // 12,500 chips is 20 big blinds of 625, reached on the fifth level (50, 100, 200, 400, 800).
    expect(likelyFinish(12_500, 50, at, 1200)?.toISOString()).toBe("2026-12-26T21:00:00.000Z");
    expect(likelyFinish(12_500, 400, at, 1200)?.toISOString()).toBe("2026-12-26T20:00:00.000Z");
  });
  it("says nothing once it could end any time, or with nothing to go on", () => {
    expect(likelyFinish(12_500, 800, at, 1200)).toBeNull();
    for (const [chips, bb] of [[0, 50], [1000, 0], [NaN, 5]]) expect(likelyFinish(chips, bb, at, 1200)).toBeNull();
  });
});

describe("nightsInOrder", () => {
  const night = (id: string, playedAt: string) => ({ id, playedAt }) as unknown as PointsNight;
  const ids = (list: ReturnType<typeof nightsInOrder<{ id: string; date: string }>>) => list.map((n) => ("night" in n ? n.night.id : n.game.id));
  const games = [{ id: "g2", date: "4 Dec 2026" }, { id: "g1", date: "1 May 2026" }];
  it("mixes both kinds, newest first, points first on the same day", () => {
    const nights = [night("p3", "2026-12-26T20:00:00Z"), night("p2", "2026-12-04T20:00:00Z"), night("p1", "2020-12-31T20:00:00Z")];
    expect(ids(nightsInOrder(games, nights))).toEqual(["p3", "p2", "g2", "g1", "p1"]);
  });
  it("copes with only one kind", () => {
    expect(ids(nightsInOrder(games, []))).toEqual(["g2", "g1"]);
    expect(ids(nightsInOrder([], [night("p1", "2026-12-26T20:00:00Z")]))).toEqual(["p1"]);
  });
});

describe("pointsYear", () => {
  const night = (chips: Record<string, number>) =>
    ({ id: "p", playedAt: "2026-12-26T20:00:00Z", startingChips: 1000, players: Object.entries(chips).map(([name, c]) => ({ name, stacks: 1, chips: c })) }) as unknown as PointsNight;
  it("finds who won the most, and shares a level lead", () => {
    const kai = night({ Kai: 2000, Toby: 0 });
    const toby = night({ Kai: 0, Toby: 2000 });
    expect(pointsYear([kai, kai, toby])).toEqual({ nights: 3, wins: 2, best: ["Kai"] });
    expect(pointsYear([kai, toby])).toEqual({ nights: 2, wins: 1, best: ["Kai", "Toby"] });
  });
  it("counts a tied night for both, and nothing for none", () => {
    expect(pointsYear([night({ Kai: 1000, Toby: 1000 })])).toEqual({ nights: 1, wins: 1, best: ["Kai", "Toby"] });
    expect(pointsYear([])).toBeNull();
  });
});
