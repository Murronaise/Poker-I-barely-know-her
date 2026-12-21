import { describe, expect, it } from "vitest";
import { nightCountdown, pickNextGame } from "./next-game";

const options = [
  { id: "b", game_date: "2027-01-02" },
  { id: "a", game_date: "2026-12-26" },
  { id: "old", game_date: "2026-12-19" },
];

describe("pickNextGame", () => {
  it("sorts upcoming dates and confirms nothing without a lock", () => {
    const { upcoming, confirmed } = pickNextGame(options, new Set(), new Set([null]), "2026-12-21");
    expect(upcoming.map((o) => o.id)).toEqual(["a", "b"]);
    expect(confirmed).toBeUndefined();
  });

  it("confirms a locked date, including next year's", () => {
    const { confirmed } = pickNextGame(options, new Set(["2027-01-02"]), new Set(), "2026-12-21");
    expect(confirmed?.id).toBe("b");
  });

  it("confirms a poll's confirmed option and ignores past locks", () => {
    const { confirmed } = pickNextGame(options, new Set(["2026-12-19"]), new Set(["a"]), "2026-12-21");
    expect(confirmed?.id).toBe("a");
  });
});

describe("nightCountdown", () => {
  it("counts in days, then weeks, across a year end and a clock change", () => {
    expect(nightCountdown("2026-12-21", "2026-12-21")).toBe("Tonight");
    expect(nightCountdown("2026-12-22", "2026-12-21")).toBe("Tomorrow");
    expect(nightCountdown("2027-01-02", "2026-12-21")).toBe("In 12 days");
    expect(nightCountdown("2027-01-29", "2026-12-21")).toBe("In 6 weeks");
    expect(nightCountdown("2027-03-29", "2027-03-27")).toBe("In 2 days");
  });
});
