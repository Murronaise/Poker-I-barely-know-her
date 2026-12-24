import { describe, expect, it } from "vitest";
import { dayCounts, dayHeadline, groupChangelogByMonth, recentEntries, sayDay, type ChangelogEntry } from "./changelog-view";

const entry = (version: string, date: string, summary?: string): ChangelogEntry => ({
  version,
  date,
  summary,
  items: [{ type: "feature", text: `item for ${version}` }],
});

describe("groupChangelogByMonth", () => {
  const entries = [
    entry("1.0.4", "December 15, 2026", "Four"),
    entry("1.0.3", "December 13, 2026"),
    entry("1.0.2", "December 13, 2026", "Two"),
    entry("1.0.1", "November 30, 2026", "One"),
  ];
  const months = groupChangelogByMonth(entries);

  it("groups by month, newest first, counting every release", () => {
    expect(months.map((m) => [m.key, m.label, m.releaseCount])).toEqual([
      ["2026-12", "December 2026", 3],
      ["2026-11", "November 2026", 1],
    ]);
  });

  it("merges same-day releases into one day with all their items", () => {
    const dec = months[0].days;
    expect(dec.map((d) => d.date)).toEqual(["December 15, 2026", "December 13, 2026"]);
    expect(dec[1].versions).toEqual(["1.0.3", "1.0.2"]);
    expect(dec[1].summaries).toEqual(["Two"]);
    expect(dec[1].items.map((i) => i.text)).toEqual(["item for 1.0.3", "item for 1.0.2"]);
  });

  it("does not merge the same day number across different months", () => {
    const m = groupChangelogByMonth([entry("2", "December 1, 2026"), entry("1", "November 1, 2026")]);
    expect(m).toHaveLength(2);
  });

  it("returns nothing for no entries and keeps unreadable dates as their own group", () => {
    expect(groupChangelogByMonth([])).toEqual([]);
    expect(groupChangelogByMonth([entry("1", "sometime")])[0].label).toBe("sometime");
  });
});

describe("the words for a day", () => {
  const list = [entry("4", "December 15, 2026"), entry("3", "December 13, 2026", "Three"), entry("2", "December 13, 2026", "Two"), entry("1", "December 1, 2026")];
  it("says the day the way we would", () => {
    expect(sayDay("December 24, 2026")).toBe("Thursday 24 December");
    expect(sayDay("sometime")).toBe("sometime");
  });
  it("has a headline whether or not it was given one", () => {
    const [{ days }] = groupChangelogByMonth(list);
    expect(days.map(dayHeadline)).toEqual(["item for 4", "Three", "item for 1"]);
  });
  it("counts what's in it", () => {
    expect(dayCounts([{ type: "fix", text: "a" }, { type: "feature", text: "b" }, { type: "feature", text: "c" }])).toBe("2 new, 1 fixed");
  });
  it("starts with whole days", () => {
    expect(recentEntries(list, 2).map((e) => e.version)).toEqual(["4", "3", "2"]);
    expect(recentEntries(list, 9)).toHaveLength(4);
  });
});
