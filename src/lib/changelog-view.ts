// The shapes and sorting behind What's New. The list itself is in changelog.ts, which is big, so
// nothing the browser runs should import it: only `import type`, or `import()` when it's asked for.

export type ChangelogItemType = "feature" | "fix" | "improvement" | "breaking";

export type ChangelogItem = {
  type: ChangelogItemType;
  text: string;
  /**
   * Hide from non-admin viewers. Use for admin tools, internal/technical
   * fixes, and anything a player has no UI surface to interact with.
   */
  adminOnly?: boolean;
  /**
   * Higher-level theme inside a release (e.g. "Game Polls", "Auth"). When a
   * release ships several feature areas at once, this lets the changelog page
   * render category sections instead of one undifferentiated list.
   */
  category?: string;
};

export type ChangelogEntry = {
  version: string;
  date: string;
  /** One-line tagline shown in the version header — describes the release. */
  summary?: string;
  items: ChangelogItem[];
};

// ---- Derived helpers ------------------------------------------------------

const TYPE_LABEL: Record<ChangelogItemType, string> = {
  feature: "New",
  improvement: "Improved",
  fix: "Fixed",
  breaking: "Changed",
};

/** Stable type-display order so groups always render the same way. */
export const TYPE_ORDER: ChangelogItemType[] = ["feature", "improvement", "fix", "breaking"];

export function typeLabel(t: ChangelogItemType): string {
  return TYPE_LABEL[t];
}

/** Group an entry's items by type, preserving in-group order. */
export function groupItemsByType(
  items: ChangelogItem[],
): Record<ChangelogItemType, ChangelogItem[]> {
  const out: Record<ChangelogItemType, ChangelogItem[]> = {
    feature: [],
    improvement: [],
    fix: [],
    breaking: [],
  };
  for (const item of items) out[item.type].push(item);
  return out;
}

/**
 * Strip admin-only items unless `viewerIsAdmin` is true. Empty entries
 * (everything was admin-only) are dropped. Used by the changelog page so
 * non-admins don't see admin-tool announcements they have no use for.
 */
export function filterChangelogForViewer(
  entries: ChangelogEntry[],
  viewerIsAdmin: boolean,
): ChangelogEntry[] {
  if (viewerIsAdmin) return entries;
  return entries
    .map((e) => ({ ...e, items: e.items.filter((i) => !i.adminOnly) }))
    .filter((e) => e.items.length > 0);
}

/**
 * One calendar day of releases, merged. Several versions shipped on the same
 * day collapse into a single entry so the page doesn't show a wall of
 * near-identical rows.
 */
export type ChangelogDay = {
  date: string;
  /** Every version released that day, newest first. */
  versions: string[];
  /** The one-line taglines of those versions (those that have one), newest first. */
  summaries: string[];
  /** All the versions' items, newest version first, original order kept. */
  items: ChangelogItem[];
};

/** A calendar month of release days, newest day first. */
export type ChangelogMonth = {
  /** Sortable key, e.g. "2026-12". Falls back to the raw date if it can't be read. */
  key: string;
  /** Display label, e.g. "December 2026". */
  label: string;
  days: ChangelogDay[];
  /** How many separate versions were released in the month (before same-day merging). */
  releaseCount: number;
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Reads a changelog date like "December 13, 2026" into its month. */
function monthOf(date: string): { key: string; label: string } {
  const m = /^([A-Za-z]+)\s+\d{1,2},\s*(\d{4})$/.exec(date.trim());
  const idx = m ? MONTH_NAMES.findIndex((n) => n.toLowerCase() === m[1].toLowerCase()) : -1;
  if (!m || idx === -1) return { key: date, label: date };
  return { key: `${m[2]}-${String(idx + 1).padStart(2, "0")}`, label: `${MONTH_NAMES[idx]} ${m[2]}` };
}

/**
 * Group changelog entries into months, merging same-day releases into one
 * day entry. Input is expected newest first (as `changelog` is); month and day
 * order follow the order they first appear, so the result is newest first too.
 */
export function groupChangelogByMonth(entries: ChangelogEntry[]): ChangelogMonth[] {
  const months = new Map<string, ChangelogMonth>();
  const days = new Map<string, ChangelogDay>();
  for (const entry of entries) {
    const { key, label } = monthOf(entry.date);
    let month = months.get(key);
    if (!month) {
      month = { key, label, days: [], releaseCount: 0 };
      months.set(key, month);
    }
    month.releaseCount += 1;

    let day = days.get(entry.date);
    if (!day) {
      day = { date: entry.date, versions: [], summaries: [], items: [] };
      days.set(entry.date, day);
      month.days.push(day);
    }
    day.versions.push(entry.version);
    if (entry.summary) day.summaries.push(entry.summary);
    day.items.push(...entry.items);
  }
  return [...months.values()];
}

/** "December 24, 2026" as the group would say it: "Thursday 24 December". Unreadable dates come back as they are. */
export function sayDay(date: string): string {
  const at = Date.parse(`${date} 12:00 UTC`);
  if (Number.isNaN(at)) return date;
  return new Date(at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");
}

/** What a day's called: its newest release with a tagline. */
export function dayHeadline(day: ChangelogDay): string {
  if (day.summaries.length > 0) return day.summaries[0];
  return day.items.length === 1 ? day.items[0].text : "Fixes and tidying up";
}

/** "3 new, 2 improved, 1 fixed". */
export function dayCounts(items: ChangelogItem[]): string {
  const byType = groupItemsByType(items);
  return TYPE_ORDER.filter((t) => byType[t].length > 0)
    .map((t) => `${byType[t].length} ${TYPE_LABEL[t].toLowerCase()}`)
    .join(", ");
}

/** The releases from the newest few days, for the page to start with. */
export function recentEntries(entries: ChangelogEntry[], days: number): ChangelogEntry[] {
  const kept = new Set<string>();
  for (const { date } of entries) {
    if (!kept.has(date) && kept.size === days) break;
    kept.add(date);
  }
  return entries.filter((e) => kept.has(e.date));
}
