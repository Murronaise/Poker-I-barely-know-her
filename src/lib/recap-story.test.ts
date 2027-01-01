import { describe, expect, it } from "vitest";
import { computeAwards, yearStandings } from "./awards";
import type { HistoricalGame } from "./historical-games";
import { buildRecapStory, questionsFor, shortGameDate, type RecapStory } from "./recap-story";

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
  const ask = (s: RecapStory, id: string) => s.questions.find((q) => q.id === id);

  it("is null for a year with no games", () => {
    expect(buildRecapStory(GAMES, 2024, JAN)).toBeNull();
    expect(buildRecapStory([], 2026, JAN)).toBeNull();
  });

  it("has the year's totals and its people in the podium picture's order", () => {
    expect(story).toMatchObject({ nights: 4, totalPot: 355, players: ["Toby", "Kai", "Tristan"], years: [2026, 2025], over: true });
  });

  it("answers each question from the nights", () => {
    expect(story.questions.map((q) => [q.id, q.names.join("+"), q.answer, q.night])).toEqual([
      ["pots", "", "£355", "4"],
      // All three came to all four.
      ["turnout", "Toby+Kai+Tristan", "4 nights", undefined],
      ["food", "Tristan", "£7.50", undefined],
      ["worst", "Tristan", "−£70", "4"],
      // Toby broke even on 1 May, which ends the run.
      ["streak", "Toby", "2 in a row", undefined],
      ["best", "Kai", "+£55", "4"],
      ["wins", "Toby", "2 nights", undefined],
      ["second", "Kai", "+£5", undefined],
      ["top", "Toby", "+£50", undefined],
    ]);
    expect(ask(story, "wins")!.line).toBe("Out of 4.");
    expect(ask(story, "second")!.line).toBe("£45 behind first place.");
    expect(ask(story, "top")!.label).toBe("Champion");
  });

  it("puts your own year before the top two, and leaves it out for anybody else", () => {
    const mine = questionsFor(story, "toby");
    expect(mine.map((q) => q.id).slice(-3)).toEqual(["you", "second", "top"]);
    expect(mine.at(-3)!.line).toBe("1st of 3. You won 2 nights and finished up 75% of the time.");
    expect(story.yours[0].running).toEqual([10, 10, 35, 50]);
    expect(questionsFor(story, undefined)).toEqual(story.questions);
    expect(questionsFor(story, "Nobody")).toEqual(story.questions);
  });

  it("only names a champion once the year is over", () => {
    const top = (iso: string) => ask(buildRecapStory(GAMES, 2026, new Date(iso))!, "top")!;
    expect(top("2026-12-31T12:00:00Z")).toMatchObject({ ask: "Who is out in front?", label: "In front" });
    expect(top("2027-01-01T12:00:00Z").label).toBe("Champion");
    // One night isn't enough to be champion of anything.
    expect(ask(buildRecapStory(GAMES, 2025, JAN)!, "top")).toMatchObject({ ask: "Who finished on top?", names: ["Kai"] });
  });

  it("names everybody who's level, and drops a question half the table would share", () => {
    const level = [["A", 20, 30], ["B", 20, 30], ["C", 20, 10], ["D", 20, 10]] as [string, number, number][];
    const s = buildRecapStory([g("2", "2026-01-09", level), g("1", "2026-01-02", level)], 2026, JAN)!;
    expect(ask(s, "turnout")).toBeUndefined();
    expect(ask(s, "second")).toBeUndefined();
    expect(ask(s, "food")).toBeUndefined();
    expect(ask(s, "top")).toMatchObject({ names: ["A", "B"], answer: "+£20" });
    // The same on both nights, so there's no one night to open.
    expect(ask(s, "best")).toMatchObject({ names: ["A", "B"], line: "On 2 Jan and 9 Jan.", night: undefined });
    expect(s.yours.map((y) => y.question.line.slice(0, 8))).toEqual(["1st of 4", "1st of 4", "3rd of 4", "3rd of 4"]);
  });

  it("only asks about the pots on a one-night year where everyone broke even", () => {
    const s = buildRecapStory([g("1", "2026-01-02", [["A", 20, 20], ["B", 20, 20]])], 2026, JAN)!;
    expect(s.questions.map((q) => [q.id, q.line])).toEqual([["pots", "All on 2 Jan."]]);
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
  it("counts only that year's, and leaves the question out when there are none", () => {
    const nights = [night("2027-01-02T20:00:00Z", 0), night("2026-12-26T20:00:00Z", 2000), night("2026-11-27T20:00:00Z", 2000)];
    const points = (list?: typeof nights) => buildRecapStory(GAMES, 2026, JAN, list)!.questions.find((q) => q.id === "points");
    expect(points(nights)).toMatchObject({ names: ["Kai"], answer: "2 nights", line: "Out of 2, all for pride." });
    expect(points()).toBeUndefined();
  });
});
