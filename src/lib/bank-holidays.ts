// UK bank holiday lookup. Used by the poll-create flow to decide whether the
// Sunday of a given weekend is a viable play day (i.e. the following Monday
// is a bank holiday, so Sunday isn't a school night).
//
// Source: https://www.gov.uk/bank-holidays.json
//   * Free, no auth, no rate limit, machine-readable.
//   * Returns three divisions. Each group picks its own. Toby's is Scotland's: it has 2nd January and
//     St Andrew's Day, which England and Wales's doesn't, and its summer bank
//     holiday is the first Monday of August instead of the last.
//
// We cache the response for 24h via Next's fetch revalidate so we don't hit
// gov.uk on every request.

import { settingsHere, type HolidayPlace } from "./groups/settings";

const FEED_URL = "https://www.gov.uk/bank-holidays.json";
const REVALIDATE_SECONDS = 60 * 60 * 24; // 24h
// Small, geographically-fixed JSON feed — a few seconds is generous. Without
// this, a hung gov.uk request would block whatever scheduled job called in
// (yearly-calendar init, or the auto-confirm/reminder cron chain) right up
// to the platform's own request timeout instead of failing soft quickly.
const FETCH_TIMEOUT_MS = 5000;

type GovUkEvent = {
  title: string;
  date: string; // YYYY-MM-DD
  notes: string;
  bunting: boolean;
};

type GovUkDivision = {
  division: string;
  events: GovUkEvent[];
};

type GovUkFeed = Record<string, GovUkDivision>;

let memoryCache: { fetchedAt: number; feed: GovUkFeed } | null = null;
const MEMORY_TTL_MS = 6 * 60 * 60 * 1000; // 6h in-process fallback

const datesIn = (feed: GovUkFeed, place: string) => new Map((feed[place]?.events ?? []).map((ev) => [ev.date, ev.title]));

/** Every bank holiday as date → name. Empty if the list can't be read, or the group doesn't go by one. */
export async function loadBankHolidays(place: HolidayPlace = settingsHere().holidays): Promise<Map<string, string>> {
  if (place === "none") return new Map();
  // Hot path — same Node process, last fetched recently.
  if (memoryCache && Date.now() - memoryCache.fetchedAt < MEMORY_TTL_MS) {
    return datesIn(memoryCache.feed, place);
  }

  try {
    const res = await fetch(FEED_URL, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`gov.uk feed returned ${res.status}`);
    const data: GovUkFeed = await res.json();
    if (!data[place]) throw new Error(`Division "${place}" not in feed`);
    memoryCache = { fetchedAt: Date.now(), feed: data };
    return datesIn(data, place);
  } catch (err) {
    // Network down or feed format changed. Fail soft — caller treats every
    // day as non-holiday, which just means Sunday options have to be opted
    // in manually rather than auto-suggested.
    console.error("[bank-holidays] failed to load feed:", err);
    return new Map();
  }
}

/** Returns the holiday name if the given date is a bank holiday, else null. */
export async function getBankHolidayName(date: Date | string): Promise<string | null> {
  const map = await loadBankHolidays();
  const key = typeof date === "string" ? date : toIsoDate(date);
  return map.get(key) ?? null;
}

/**
 * Sunday is "playable" when the *following* Monday is a bank holiday — no
 * work the next day so a late game is fine.
 */
export async function isSundayPlayable(sunday: Date): Promise<{
  playable: boolean;
  holidayName: string | null;
}> {
  if (sunday.getDay() !== 0) {
    return { playable: false, holidayName: null };
  }
  const monday = new Date(sunday);
  monday.setDate(monday.getDate() + 1);
  const holidayName = await getBankHolidayName(monday);
  return { playable: holidayName !== null, holidayName };
}

/** Format a Date as YYYY-MM-DD using its local components (matches gov.uk). */
export function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
