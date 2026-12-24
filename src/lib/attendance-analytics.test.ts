import { describe, expect, it } from "vitest";
import { attendanceSummary, bestTurnoutDay, monthlyTrend, playerAbsences, weekdayTurnout } from "./attendance-analytics";
import type { HistoricalGame } from "./historical-games";

const g = (playedAt: string, names: string[]): HistoricalGame => ({
  id: playedAt,
  date: playedAt,
  playedAt,
  duration: "3h",
  blinds: "",
  totalPot: 0,
  location: "",
  players: names.map((name) => ({ name, buyIn: 25, cashOut: 25, food: 0 })),
});

// 2026-12-15 is a Tuesday. 2026-12-11 Fri, 2026-11-27 Fri, 2026-10-02 Fri, 2026-11-04 Wed.
const GAMES = [
  g("2026-12-11", ["Toby", "Harry", "Jake"]),
  g("2026-11-27", ["Toby", "Harry", "Kai", "Jake"]),
  g("2026-11-04", ["Toby", "Kai"]),
  g("2026-10-02", ["Toby", "Tony"]),
];
const TODAY = "2026-12-15";

describe("playerAbsences", () => {
  it("sorts longest absence first, never-played last", () => {
    const rows = playerAbsences(GAMES, ["Toby", "Harry", "Jake", "Kai", "Tony", "Newbie"], TODAY);
    expect(rows.map((r) => r.name)).toEqual(["Tony", "Kai", "Harry", "Jake", "Toby", "Newbie"]);
    expect(rows[0]).toMatchObject({ name: "Tony", lastPlayedKey: "2026-10-02", weeksAgo: 10, gamesPlayed: 1 });
    expect(rows.find((r) => r.name === "Kai")?.weeksAgo).toBe(2);
    expect(rows.find((r) => r.name === "Toby")?.weeksAgo).toBe(0);
    expect(rows[rows.length - 1]).toMatchObject({ name: "Newbie", lastPlayedKey: null, weeksAgo: null, gamesPlayed: 0 });
  });

  it("matches names case-insensitively and adds players missing from the roster", () => {
    const rows = playerAbsences(GAMES, ["toby"], TODAY);
    expect(rows.filter((r) => r.name.toLowerCase() === "toby")).toHaveLength(1);
    expect(rows.find((r) => r.name === "Tony")).toBeTruthy();
  });
});

describe("weekdayTurnout", () => {
  it("returns all seven days, Monday first, with averages", () => {
    const rows = weekdayTurnout(GAMES);
    expect(rows.map((r) => r.short)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    const fri = rows.find((r) => r.short === "Fri")!;
    expect(fri.games).toBe(3);
    expect(fri.avgPlayers).toBeCloseTo((3 + 4 + 2) / 3);
    expect(rows.find((r) => r.short === "Wed")!.games).toBe(1);
    expect(rows.find((r) => r.short === "Mon")).toMatchObject({ games: 0, avgPlayers: 0 });
  });
});

describe("monthlyTrend", () => {
  it("keeps quiet months and ends at the current month", () => {
    const rows = monthlyTrend(GAMES, TODAY);
    expect(rows.map((r) => r.key)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(rows[1]).toMatchObject({ games: 2, avgPlayers: 3, label: "Nov 26" });
    expect(monthlyTrend([g("2026-08-01", ["A"])], TODAY).find((r) => r.key === "2026-09")).toMatchObject({
      games: 0,
      avgPlayers: null,
    });
  });

  it("caps the window and handles no games", () => {
    expect(monthlyTrend(GAMES, TODAY, 2).map((r) => r.key)).toEqual(["2026-11", "2026-12"]);
    expect(monthlyTrend([], TODAY)).toEqual([]);
  });
});

describe("attendanceSummary", () => {
  it("averages headcount across games", () => {
    expect(attendanceSummary(GAMES)).toEqual({ games: 4, avgPlayers: 11 / 4 });
    expect(attendanceSummary([])).toEqual({ games: 0, avgPlayers: 0 });
  });
});

describe("points nights", () => {
  it("count as turning up", () => {
    const pointsNight = { date: "2026-12-26T20:00:00Z", playedAt: "2026-12-26T20:00:00Z", players: [{ name: "Zed" }] };
    const zed = (nights: Parameters<typeof playerAbsences>[0]) => playerAbsences(nights, ["Zed"], "2026-12-30").find((p) => p.name === "Zed");
    expect(zed(GAMES)?.lastPlayedKey ?? null).toBeNull();
    expect(zed([...GAMES, pointsNight])).toMatchObject({ lastPlayedKey: "2026-12-26", weeksAgo: 0 });
  });
});

describe("bestTurnoutDay", () => {
  const day = (short: string, games: number, avgPlayers: number) => ({ short, games, avgPlayers }) as never;
  it("goes by players a night, not how often it's been played", () => {
    expect(bestTurnoutDay([day("Thu", 5, 5.4), day("Fri", 4, 6.3)])?.short).toBe("Fri");
  });
  it("leaves out a day that's hardly been tried, unless that's all there is", () => {
    expect(bestTurnoutDay([day("Fri", 4, 6.3), day("Mon", 1, 9)])?.short).toBe("Fri");
    expect(bestTurnoutDay([day("Mon", 1, 9), day("Tue", 0, 0)])?.short).toBe("Mon");
  });
  it("has no answer before anybody's played", () => {
    expect(bestTurnoutDay([day("Tue", 0, 0)])).toBeNull();
  });
});
