import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { buildWelcomeStory, houseFacts, nightsPlayed } from "./welcome-story";

/** A night, as { name: [in, out] }. */
const night = (date: string, players: Record<string, [number, number]>, location = "Toby's House"): HistoricalGame => ({
  id: date, date, duration: "4h 00m", blinds: "", totalPot: 0, location,
  players: Object.entries(players).map(([name, [buyIn, cashOut]]) => ({ name, buyIn, cashOut, food: 0 })),
});

// Newest first, as the app serves them. All Fridays but the 19th, a Saturday.
const GAMES = [
  night("2026-12-25", { Jake: [25, 35], Kai: [25, 15], Ben: [50, 50] }),
  night("2026-12-19", { jake: [25, 0], Kai: [25, 50], Ben: [25, 25] }, "Ben's"),
  night("2026-12-04", { Jake: [25, 81.5], Kai: [25, 0], Ben: [25, 0] }),
];

describe("their nights", () => {
  it("lists them oldest first, whatever the capitals", () => {
    expect(nightsPlayed(GAMES, " JAKE ").map((n) => n.date)).toEqual(["2026-12-04", "2026-12-19", "2026-12-25"]);
  });
  it("adds up a name that's on the same night twice", () => {
    const twice = night("2026-01-02", { Jake: [25, 0] });
    twice.players.push({ name: "Jake", buyIn: 25, cashOut: 60, food: 0 });
    expect(nightsPlayed([twice], "Jake")).toMatchObject([{ buyIn: 50, cashOut: 60, net: 10 }]);
  });
});

describe("their story", () => {
  it("finds their best night and how often they finished up", () => {
    const story = buildWelcomeStory(GAMES, "Jake")!;
    expect(story.best).toMatchObject({ date: "2026-12-04", net: 56.5 });
    expect(story.ahead).toBe(2);
  });
  it("still has a best night for someone who's never finished up", () => {
    expect(buildWelcomeStory([night("2026-12-04", { Al: [25, 0] }), night("2026-11-06", { Al: [25, 20] })], "Al")).toMatchObject({ ahead: 0, best: { net: -5 } });
  });
  it("picks whoever they're nearest to being level with", () => {
    // Kai and Ben are one each, with one night level.
    expect(buildWelcomeStory(GAMES, "Kai")!.rival).toMatchObject({ opponent: "Ben", ahead: 1, behind: 1, sharedGames: 3 });
    expect(buildWelcomeStory(GAMES, "Ben")!.rival).toMatchObject({ opponent: "Kai" });
    // Jake's 2-1 up on both of them, but Kai's money is closer to his.
    expect(buildWelcomeStory(GAMES, "Jake")!.rival).toMatchObject({ opponent: "Kai", ahead: 2, behind: 1 });
  });
  it("has no rival after one night, and no story before the first", () => {
    expect(buildWelcomeStory([GAMES[0]], "Jake")!.rival).toBeNull();
    expect(buildWelcomeStory(GAMES, "Sam")).toBeNull();
  });
});

describe("how it goes here", () => {
  it("uses what's most common", () => {
    expect(houseFacts(GAMES)).toEqual({ buyIn: 25, place: "Toby's House", weekday: "Friday" });
  });
  it("says nothing when there's nothing to go on", () => {
    expect(houseFacts([])).toEqual({ buyIn: null, place: null, weekday: null });
  });
});
