import { describe, expect, it } from "vitest";
import { frontRunner, playableWeekends } from "./playable-weekends";
import type { OptionTally, PollOption } from "./polls";

const night = (game_date: string, is_bank_holiday = false): PollOption => ({
  id: game_date, poll_id: "p", game_date, start_time: "19:30:00", label: "", is_bank_holiday,
});

/** Every Friday and Saturday from 1 Dec 2026 to 28 Feb 2027, plus two eves. */
const options: PollOption[] = [night("2026-12-24", true), night("2026-12-31", true)];
for (let d = new Date(2026, 11, 1); d <= new Date(2027, 1, 28); d.setDate(d.getDate() + 1)) {
  if (d.getDay() === 5 || d.getDay() === 6) {
    options.push(night(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`));
  }
}
const dates = (today: Date, count?: number) => playableWeekends(options, today, count).map((w) => w.nights.map((n) => n.game_date));

describe("playableWeekends", () => {
  it("keeps only first and last weekends, with bank-holiday eves", () => {
    expect(dates(new Date(2026, 11, 21))).toEqual([
      ["2026-12-24", "2026-12-25", "2026-12-26"],
      ["2026-12-31", "2027-01-01", "2027-01-02"],
      ["2027-01-29", "2027-01-30"],
    ]);
  });

  it("still shows tonight, but not last night, part-way through a weekend", () => {
    expect(dates(new Date(2026, 11, 26), 2)[0]).toEqual(["2026-12-26"]);
  });

  it("moves on, without coming up short, once a weekend is over", () => {
    const sunday = dates(new Date(2026, 11, 27));
    expect(sunday[0][0]).toBe("2026-12-31");
    expect(sunday).toHaveLength(3);
  });

  it("is empty when the calendar has no dates", () => {
    expect(playableWeekends([], new Date(2026, 11, 21))).toEqual([]);
  });
});

describe("frontRunner", () => {
  const a = night("2027-01-01");
  const b = night("2027-01-02");
  const tally = (yes: number, maybe: number) => ({ yes, maybe }) as OptionTally;

  it("needs at least one yes", () => {
    expect(frontRunner([a, b], new Map([[a.id, tally(0, 3)]]))).toBeNull();
  });
  it("goes by yeses, then maybes, then the earlier date", () => {
    expect(frontRunner([a, b], new Map([[a.id, tally(1, 4)], [b.id, tally(2, 0)]]))).toBe(b);
    expect(frontRunner([a, b], new Map([[a.id, tally(2, 0)], [b.id, tally(2, 1)]]))).toBe(b);
    expect(frontRunner([b, a], new Map([[a.id, tally(2, 1)], [b.id, tally(2, 1)]]))).toBe(a);
  });
});
