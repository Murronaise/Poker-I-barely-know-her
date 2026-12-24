import { describe, expect, it } from "vitest";
import { computeAwards, yearStandings } from "./awards";
import type { HistoricalGame } from "./historical-games";
import { buildRecapStory, shortGameDate } from "./recap-story";

const g = (id: string, playedAt: string, players: [string, number, number, number?][]): HistoricalGame => ({
  id,
  date: playedAt,
  playedAt,
  duration: "3h",
  blinds: "",
  totalPot: players.reduce((t, p) => t + p[1], 0),
  location: "",
  players: players.map(([name, buyIn, cashOut, food = 0]) => ({ name, buyIn, cashOut, food })),
});
const JAN = new Date("2027-01-05T12:00:00Z");

// Newest first, as the app stores them.
const GAMES = [
  g("4", "2026-12-04", [["Kai", 25, 80, 5], ["Toby", 25, 40], ["Tristan", 80, 10]]),
  g("3", "2026-08-29", [["Kai", 25, 10], ["toby", 25, 50], ["Tristan", 25, 15]]),
  g("2", "2026-05-01", [["Kai", 25, 0], ["Toby", 25, 25], ["Tristan", 25, 50]]),
  g("1", "2026-03-01", [["Kai", 25, 15], ["Toby", 25, 35], ["Tristan", 25, 25, 7.5]]),
  g("0", "2025-12-31", [["Kai", 10, 500]]),
];

describe("buildRecapStory", () => {
  const story = buildRecapStory(GAMES, 2026, JAN)!;

  it("is null for a year with no games", () => {
    expect(buildRecapStory(GAMES, 2024, JAN)).toBeNull();
    expect(buildRecapStory([], 2026, JAN)).toBeNull();
  });

  it("lists the year's nights oldest first with the totals", () => {
    expect(story.nights).toEqual([
      { date: "1 Mar", pot: 75 },
      { date: "1 May", pot: 75 },
      { date: "29 Aug", pot: 75 },
      { date: "4 Dec", pot: 130 },
    ]);
    expect(story.totalPot).toBe(355);
    expect(story.totalFood).toBe(12.5);
    expect(story.biggestPot).toEqual({ date: "4 Dec", pot: 130 });
    expect(story.bestNight).toEqual({ player: "Kai", net: 55, date: "4 Dec" });
    expect(story.worstNight).toEqual({ player: "Tristan", net: -70, date: "4 Dec" });
  });

  it("sums up each player's year, best first", () => {
    expect(story.players.map((p) => [p.name, p.rank, p.net])).toEqual([
      ["Toby", 1, 50],
      ["Kai", 2, 5],
      ["Tristan", 3, -55],
    ]);
    // Break-even on 1 May is not a night ahead.
    expect(story.players[0]).toMatchObject({
      nights: 4,
      ahead: 3,
      best: { net: 25, date: "29 Aug" },
      worst: { net: 0, date: "1 May" },
    });
  });

  it("has the same awards as the full recap, ending on the biggest winner", () => {
    const recap = computeAwards(GAMES, 2026, JAN).awards;
    expect(story.awards).toHaveLength(recap.length);
    expect(story.awards).toEqual(expect.arrayContaining(recap));
    expect(story.awards[0].id).toBe("most-rebuys");
    expect(story.awards.at(-1)!.id).toBe("biggest-winner");
    expect(story.awards.at(-1)!.player).toBe(story.players[0].name);
  });

  it("only calls the year wrapped from December", () => {
    const at = (iso: string) => buildRecapStory(GAMES, 2026, new Date(iso))!.wrapped;
    expect(at("2026-11-30T12:00:00Z")).toBe(false);
    expect(at("2026-12-01T12:00:00Z")).toBe(true);
    expect(at("2027-06-01T12:00:00Z")).toBe(true);
  });

  it("copes with a one-night year where everyone broke even", () => {
    const s = buildRecapStory([g("1", "2026-01-02", [["A", 20, 20], ["B", 20, 20]])], 2026, JAN)!;
    expect(s.bestNight).toBeNull();
    expect(s.worstNight).toBeNull();
    expect(s.players[0].best).toEqual(s.players[0].worst);
  });
});

describe("award figures", () => {
  const figure = (id: string) => computeAwards(GAMES, 2026, JAN).awards.find((a) => a.id === id)?.figure;

  it("match the numbers in the award's text", () => {
    expect(figure("biggest-winner")).toEqual({ kind: "lead", net: 50, runnerUp: { player: "Kai", net: 5 } });
    expect(figure("luckiest-night")).toEqual({ kind: "night", buyIn: 25, cashOut: 80 });
    expect(figure("iron-man")).toEqual({ kind: "count", on: 4, of: 4 });
    expect(figure("felt-collector")).toEqual({ kind: "count", on: 1, of: 4 });
    expect(figure("most-rebuys")).toEqual({ kind: "rebuys", count: 3 });
    expect(figure("comeback-kid")).toEqual({ kind: "climb", low: -50, final: 5 });
    expect(figure("most-improved")).toEqual({ kind: "halves", first: -17.5, second: 20 });
  });

  it("a one-night player can't be the runner-up to a season champion", () => {
    const games = [
      g("1", "2026-10-01", [["A", 20, 50], ["B", 20, 25], ["Guest", 20, 40]]),
      g("2", "2026-11-01", [["A", 20, 30], ["B", 20, 25]]),
    ];
    const champ = computeAwards(games, 2026, JAN).awards.find((a) => a.id === "season-champion");
    expect(champ?.figure).toEqual({ kind: "lead", net: 40, runnerUp: { player: "B", net: 10 } });
  });
});

it("yearStandings breaks ties like the Biggest Winner award", () => {
  const games = [
    g("1", "2026-01-01", [["Zed", 20, 40], ["Amy", 20, 30]]),
    g("2", "2026-01-08", [["Amy", 20, 30]]),
    g("3", "2026-01-15", [["Bob", 20, 40]]),
  ];
  expect(yearStandings(games, 2026).map((p) => p.name)).toEqual(["Bob", "Zed", "Amy"]);
});

it("shortGameDate drops the year and leaves unreadable dates alone", () => {
  expect(shortGameDate("4 Dec 2026")).toBe("4 Dec");
  expect(shortGameDate("someday")).toBe("someday");
});

describe("points nights in the story", () => {
  const night = (playedAt: string, kai: number) =>
    ({ id: playedAt, playedAt, startingChips: 1000, players: [{ name: "Kai", stacks: 1, chips: kai }, { name: "Toby", stacks: 1, chips: 2000 - kai }] }) as unknown as NonNullable<Parameters<typeof buildRecapStory>[3]>[number];
  it("counts only that year's, and leaves the slide out when there are none", () => {
    const nights = [night("2027-01-02T20:00:00Z", 0), night("2026-12-26T20:00:00Z", 2000), night("2026-11-27T20:00:00Z", 2000)];
    expect(buildRecapStory(GAMES, 2026, JAN, nights)!.points).toEqual({ nights: 2, wins: 2, best: ["Kai"] });
    expect(buildRecapStory(GAMES, 2026, JAN)!.points).toBeNull();
  });
});
