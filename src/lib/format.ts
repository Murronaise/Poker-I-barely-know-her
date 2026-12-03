/**
 * Formats a currency value in GBP (Sterling) with exactly 2 decimal places.
 * e.g., 10 => £10.00, 10.1 => £10.10, -10.1 => -£10.10
 */
export function formatCurrency(amount: number, showSign: boolean = false): string {
  const absolute = Math.abs(amount);
  const formatted = absolute.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  if (amount >= 0) {
    return `${showSign ? "+" : ""}£${formatted}`;
  } else {
    return `-£${formatted}`;
  }
}

// ---------------------------------------------------------------------------
// Game dates
// ---------------------------------------------------------------------------
// One canonical display format for game dates across the site: "1 May 2026"
// (day, short month, year; no leading zero, no comma). Game dates have come
// from several places over time — the hardcoded seed ("May 1, 2026"), the
// `games.date_label` column ("30 May 2026"), free text typed into the admin
// edit form, ISO ids ("2026-05-01") and ISO timestamps (`played_at`). The
// parser below accepts all of them without relying on `new Date(string)`,
// whose handling of non-ISO strings differs between browsers.
//
// Timestamps are read in Europe/London so a game that ended at 00:30 BST
// lands on the same calendar day for the server (UTC) and every browser.

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const GAME_TIME_ZONE = "Europe/London";

export type GameCalendarDate = {
  year: number;
  /** 1..12 */
  month: number;
  day: number;
  /** "Jan".."Dec" */
  monthShort: string;
};

let londonPartsFormatter: Intl.DateTimeFormat | null = null;

function calendarDate(year: number, month: number, day: number): GameCalendarDate | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day < 1 || day > daysInMonth) return null;
  return { year, month, day, monthShort: MONTHS_SHORT[month - 1] };
}

function calendarDateFromInstant(d: Date): GameCalendarDate | null {
  if (!Number.isFinite(d.getTime())) return null;
  londonPartsFormatter ??= new Intl.DateTimeFormat("en-GB", {
    timeZone: GAME_TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = londonPartsFormatter.formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  return calendarDate(get("year"), get("month"), get("day"));
}

function monthFromName(name: string): number | null {
  const lower = name.toLowerCase();
  if (lower.length < 3) return null;
  const idx = MONTHS_SHORT.findIndex((m) => lower.startsWith(m.toLowerCase()));
  return idx === -1 ? null : idx + 1;
}

/**
 * Parse any game date the app has stored into calendar parts, or null if it
 * can't be read. Accepts "1 May 2026", "May 1, 2026", "Fri 1 May 2026",
 * "01/05/2026" (UK order), "2026-05-01", ISO timestamps and Date objects.
 */
export function parseGameDate(
  input: string | Date | null | undefined,
): GameCalendarDate | null {
  if (input === null || input === undefined) return null;
  if (input instanceof Date) return calendarDateFromInstant(input);
  const s = input.trim();
  if (!s) return null;

  // ISO calendar date: 2026-05-01. Read as a calendar day, not UTC midnight.
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return calendarDate(+m[1], +m[2], +m[3]);

  // ISO timestamp (played_at, created_at, ...), including Postgres text
  // form "2026-05-29 23:00:00+00".
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) {
    const iso = s.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
    return calendarDateFromInstant(new Date(iso));
  }

  // Day-first: "1 May 2026", "01 May, 2026", "1st May 2026", "Fri 1 May 2026".
  m = /^(?:[A-Za-z]+,?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\.?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const month = monthFromName(m[2]);
    return month ? calendarDate(+m[3], month, +m[1]) : null;
  }

  // Month-first: "May 1, 2026", "Fri, May 1, 2026".
  m = /^(?:[A-Za-z]+,?\s+)?([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const month = monthFromName(m[1]);
    return month ? calendarDate(+m[3], month, +m[2]) : null;
  }

  // Numeric UK order: 01/05/2026, 1-5-2026, 1.5.2026.
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return calendarDate(+m[3], +m[2], +m[1]);

  return null;
}

/**
 * Sortable "YYYY-MM-DD" key for a game date, or "" when it can't be parsed
 * (so unknown dates sort before every real one in an ascending sort).
 */
export function gameDateKey(input: string | Date | null | undefined): string {
  const d = parseGameDate(input);
  if (!d) return "";
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

/**
 * Canonical display date: "1 May 2026". `{ year: false }` gives "1 May" for
 * tight spaces such as chart axes; `{ weekday: true }` prefixes "Fri".
 * Unparseable input is returned trimmed rather than dropped.
 */
export function formatGameDate(
  input: string | Date | null | undefined,
  options: { year?: boolean; weekday?: boolean } = {},
): string {
  const d = parseGameDate(input);
  if (!d) return typeof input === "string" ? input.trim() : "";
  let out = `${d.day} ${d.monthShort}`;
  if (options.year !== false) out += ` ${d.year}`;
  if (options.weekday) {
    const dow = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
    out = `${WEEKDAYS_SHORT[dow]} ${out}`;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Durations
// ---------------------------------------------------------------------------

function parseDurationMinutes(input: number | string | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    return Number.isFinite(input) && input >= 0 ? Math.round(input) : null;
  }
  const s = input.trim().toLowerCase();
  if (!s) return null;

  // "4h 00m", "06h 11m", "4h", "2.5h", "4 hours 30 mins", "4h30".
  let m = /^(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(?:(\d+)\s*(?:m(?:ins?|inutes?)?)?)?$/.exec(s);
  if (m) return Math.round(parseFloat(m[1]) * 60 + (m[2] ? parseInt(m[2], 10) : 0));

  // "90m", "90 mins".
  m = /^(\d+)\s*m(?:ins?|inutes?)?$/.exec(s);
  if (m) return parseInt(m[1], 10);

  // "4:30".
  m = /^(\d+):(\d{2})$/.exec(s);
  if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);

  return null;
}

/**
 * Canonical display duration: "4h 00m" (hours without a leading zero,
 * minutes always two digits). Takes minutes or any stored label ("06h 11m",
 * "2.5h", "90m", "4:30"). Unparseable strings are returned trimmed.
 */
export function formatDuration(input: number | string | null | undefined): string {
  const mins = parseDurationMinutes(input);
  if (mins === null) return typeof input === "string" ? input.trim() : "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}
