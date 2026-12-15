import { describe, expect, it } from "vitest";
import { groupChangelogByMonth, releaseKind, type ChangelogEntry } from "./changelog";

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

describe("releaseKind", () => {
  it("is major when a release adds a feature or changes how things work", () => {
    expect(releaseKind([{ type: "fix", text: "a" }, { type: "feature", text: "b" }])).toBe("major");
    expect(releaseKind([{ type: "breaking", text: "a" }])).toBe("major");
  });
  it("is minor when a release is only fixes and improvements", () => {
    expect(releaseKind([{ type: "fix", text: "a" }, { type: "improvement", text: "b" }])).toBe("minor");
    expect(releaseKind([])).toBe("minor");
  });
  it("counts major and minor releases per day", () => {
    const fix: ChangelogEntry = { version: "1.0.5", date: "December 15, 2026", items: [{ type: "fix", text: "x" }] };
    const [month] = groupChangelogByMonth([fix, entry("1.0.4", "December 15, 2026")]);
    expect([month.days[0].majorCount, month.days[0].minorCount]).toEqual([1, 1]);
  });
});
