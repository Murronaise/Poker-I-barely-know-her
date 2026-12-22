import { describe, expect, it } from "vitest";
import { calendarNights } from "./calendar-nights";

// Scotland's bank holidays for 2027, from https://www.gov.uk/bank-holidays.json
const SCOTLAND_2027 = new Map(
  ["01-01", "01-04", "03-26", "05-03", "05-31", "08-02", "11-30", "12-27", "12-28"].map((d) => [`2027-${d}`, "Holiday"]),
);

describe("calendarNights", () => {
  const nights = calendarNights(2027, SCOTLAND_2027);
  const on = (date: string) => nights.find((n) => n.game_date === date);

  it("offers Sunday 3 January, because Monday the 4th is a bank holiday", () => {
    expect(on("2027-01-03")).toEqual({
      game_date: "2027-01-03",
      label: "Sunday (bank holiday Monday)",
      is_bank_holiday: true,
    });
  });

  it("offers every night before a bank holiday, whatever day it falls on", () => {
    expect(nights.filter((n) => n.is_bank_holiday).map((n) => n.game_date)).toEqual([
      "2027-01-03", // 2nd January, moved to Monday the 4th
      "2027-03-25", // Good Friday
      "2027-05-02",
      "2027-05-30",
      "2027-08-01",
      "2027-11-29", // St Andrew's Day is a Tuesday
      "2027-12-26",
      "2027-12-27", // Boxing Day, moved to Tuesday the 28th
    ]);
    expect(on("2027-03-25")?.label).toBe("Thursday (bank holiday Friday)");
  });

  it("offers every Friday and Saturday of the year and no other plain night", () => {
    expect(on("2027-01-01")).toEqual({ game_date: "2027-01-01", label: "Friday", is_bank_holiday: false });
    expect(nights.filter((n) => !n.is_bank_holiday)).toHaveLength(53 + 52);
    expect(on("2027-01-10")).toBeUndefined();
    expect(nights.every((n) => n.game_date.startsWith("2027-"))).toBe(true);
  });
});
