import { describe, expect, it } from "vitest";
import { buildWrapPush, mostRecentFinishedQuarter, quarterToWrapToday, WRAP_SEND_WINDOW_DAYS } from "./quarterly-wrap";
import { computeQuarterAwards } from "./awards";
import { parseSeasonId } from "./seasons";
import type { HistoricalGame } from "./historical-games";

const g = (id: string, playedAt: string, players: [string, number, number][]): HistoricalGame => ({
  id,
  date: playedAt,
  playedAt,
  duration: "3h",
  blinds: "",
  totalPot: 0,
  location: "",
  players: players.map(([name, buyIn, cashOut]) => ({ name, buyIn, cashOut, food: 0 })),
});

describe("quarterToWrapToday", () => {
  it("fires on the first day of a new quarter, wrapping the one that just ended", () => {
    expect(quarterToWrapToday(new Date("2027-01-01T08:00:00Z"))?.id).toBe("2026-Q4");
    expect(quarterToWrapToday(new Date("2026-04-01T08:00:00Z"))?.id).toBe("2026-Q1");
    expect(quarterToWrapToday(new Date("2026-07-01T08:00:00Z"))?.id).toBe("2026-Q2");
    expect(quarterToWrapToday(new Date("2026-10-01T08:00:00Z"))?.id).toBe("2026-Q3");
  });

  it(`keeps firing for ${WRAP_SEND_WINDOW_DAYS} days into the new quarter, then stops`, () => {
    const lastDay = new Date(`2027-01-0${WRAP_SEND_WINDOW_DAYS}T08:00:00Z`);
    expect(quarterToWrapToday(lastDay)?.id).toBe("2026-Q4");
    const dayAfter = new Date(`2027-01-0${WRAP_SEND_WINDOW_DAYS + 1}T08:00:00Z`);
    expect(quarterToWrapToday(dayAfter)).toBeNull();
  });

  it("null on any day that isn't right after a quarter boundary", () => {
    expect(quarterToWrapToday(new Date("2026-06-15T08:00:00Z"))).toBeNull();
    expect(quarterToWrapToday(new Date("2026-10-15T08:00:00Z"))).toBeNull();
    expect(quarterToWrapToday(new Date("2026-12-31T08:00:00Z"))).toBeNull();
  });
});

describe("buildWrapPush", () => {
  const q4 = parseSeasonId("2026-Q4")!;
  const now = new Date("2027-01-02T08:00:00Z");

  it("builds the push copy from the Quarter Champion award", () => {
    const games = [
      g("1", "2026-10-01", [["Toby", 20, 162.8], ["Kai", 20, 0]]),
      g("2", "2026-11-01", [["Toby", 20, 0], ["Kai", 20, 20]]),
    ];
    const wrap = computeQuarterAwards(games, q4, now);
    const push = buildWrapPush(q4, wrap);
    expect(push).not.toBeNull();
    expect(push!.title).toBe("Q4 2026 is in the books");
    expect(push!.body).toContain("Toby leads the quarter at");
    expect(push!.webUrl).toBe("/recap/2026/q4#awards");
  });

  it("null when nobody qualifies as champion — never sends an empty wrap", () => {
    const wrap = computeQuarterAwards([], q4, now);
    expect(buildWrapPush(q4, wrap)).toBeNull();

    // One single night isn't enough to be eligible (MIN_NIGHTS_FOR_CHAMPION),
    // even though Biggest Winner still has a real answer.
    const oneNight = [g("1", "2026-10-01", [["A", 20, 60], ["B", 20, 0]])];
    const wrap2 = computeQuarterAwards(oneNight, q4, now);
    expect(wrap2.awards.find((a) => a.id === "biggest-winner")).toBeTruthy();
    expect(buildWrapPush(q4, wrap2)).toBeNull();
  });
});

describe("mostRecentFinishedQuarter", () => {
  it("picks the newest finished quarter that has games, within the banner window", () => {
    const games = [
      g("1", "2026-04-01", [["A", 20, 40]]), // Q2
      g("2", "2026-10-01", [["A", 20, 40]]), // Q4
    ];
    const now = new Date("2027-01-02T08:00:00Z"); // shortly after Q4 ends
    expect(mostRecentFinishedQuarter(games, now)?.id).toBe("2026-Q4");
  });

  it("null once outside the banner window, and for an in-progress quarter", () => {
    const games = [g("1", "2026-10-01", [["A", 20, 40]])]; // Q4
    expect(mostRecentFinishedQuarter(games, new Date("2026-11-15T08:00:00Z"))).toBeNull(); // Q4 not finished yet
    expect(mostRecentFinishedQuarter(games, new Date("2027-06-01T08:00:00Z"))).toBeNull(); // long since finished
  });

  it("null with no games at all", () => {
    expect(mostRecentFinishedQuarter([], new Date("2027-01-02T08:00:00Z"))).toBeNull();
  });
});
