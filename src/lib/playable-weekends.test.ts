import { describe, expect, it } from "vitest";
import { frontRunners, leadingWeekend, nameNights, playableWeekends } from "./playable-weekends";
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

  it("keeps a weekend that spills into the next month, through to a Monday night", () => {
    // Fri 30 Oct 2026 is October's last Friday; Sun 1 and Mon 2 Nov belong to its weekend.
    const spill = ["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02", "2026-11-06"].map((d) => night(d));
    const first = (day: number) => playableWeekends(spill, new Date(2026, 10, day))[0];
    expect(first(1).nights.map((n) => n.game_date)).toEqual(["2026-11-01", "2026-11-02"]);
    expect(first(2).nights.map((n) => n.game_date)).toEqual(["2026-11-02"]);
    expect(first(3).fridayIso).toBe("2026-11-06");
  });

  it("is empty when the calendar has no dates", () => {
    expect(playableWeekends([], new Date(2026, 11, 21))).toEqual([]);
  });
});

describe("who's in front", () => {
  const [fri, sat, later] = [night("2027-01-01"), night("2027-01-02"), night("2027-01-29")];
  const votes = (...rows: [PollOption, number][]) =>
    new Map(rows.map(([o, yes]) => [o.id, { yes, maybe: 0 } as OptionTally]));

  it("needs at least one yes", () => {
    expect(frontRunners([fri, sat], votes([fri, 0]))).toEqual([]);
    expect(leadingWeekend(playableWeekends(options, new Date(2026, 11, 28)), new Map())).toBeNull();
  });
  it("returns the single leader, or everyone level with it in date order", () => {
    expect(frontRunners([fri, sat], votes([fri, 1], [sat, 2]))).toEqual([sat]);
    expect(frontRunners([sat, fri], votes([fri, 2], [sat, 2]))).toEqual([fri, sat]);
  });
  it("picks the weekend with the best night, the earlier one when level", () => {
    const weekends = playableWeekends([fri, sat, later], new Date(2026, 11, 28));
    expect(leadingWeekend(weekends, votes([fri, 1], [later, 3]))?.fridayIso).toBe("2027-01-29");
    expect(leadingWeekend(weekends, votes([sat, 3], [later, 3]))?.fridayIso).toBe("2027-01-01");
  });
  it("names one, two or three nights", () => {
    expect(nameNights([fri])).toBe("Friday");
    expect(nameNights([fri, sat])).toBe("Friday and Saturday");
    expect(nameNights([night("2026-12-31"), fri, sat], { weekday: "short", joiner: "or" })).toBe("Thu, Fri or Sat");
  });
});
