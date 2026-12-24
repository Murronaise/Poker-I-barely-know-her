import { formatMoney } from "./money";

/**
 * Formats a GBP amount: 10 => £10.00, -10.1 => −£10.10, signed 10 => +£10.00.
 * Thin wrapper over formatMoney (src/lib/money.ts), kept for existing callers.
 */
export function formatCurrency(amount: number, showSign: boolean = false): string {
  return formatMoney(amount, { signed: showSign });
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

/** Today's date in the UK, YYYY-MM-DD, whatever the device's own timezone. */
export function todayUkIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: GAME_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * "Today" as a local-midnight Date whose year/month/day match the UK's
 * calendar date, not the runtime's own timezone. A server process running in
 * UTC, or a browser for someone travelling abroad, can have a local midnight
 * that falls on a different UK calendar day — especially during BST (late
 * March to late October) near midnight — which makes raw `new Date()` wrong
 * wherever the caller reads back `getFullYear`/`getMonth`/`getDate` or does
 * `setDate`/`setHours` arithmetic on "today" (E6). Shared here instead of
 * duplicated per call site; isomorphic (no "use server"/"use client"), so
 * safe to import from both client components and server code.
 */
export function todayUk(): Date {
  const [y, m, d] = todayUkIso().split("-").map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d);
}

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

/** "2026-12-05" → "Sat 5 Dec". TZ-independent. */
export function formatIsoDateShort(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "19:30:00" → "7:30pm", "19:00:00" → "7pm". Returns "" for junk input. */
export function formatStartTime(time: string | null | undefined): string {
  if (!time) return "";
  const [hhRaw, mmRaw] = time.split(":");
  const hh = parseInt(hhRaw, 10);
  const mm = parseInt(mmRaw ?? "0", 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "";
  const suffix = hh >= 12 ? "pm" : "am";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm === 0 ? `${h12}${suffix}` : `${h12}:${String(mm).padStart(2, "0")}${suffix}`;
}

let clockFormatter: Intl.DateTimeFormat | null = null;

/** When something happened, by the clock here: "9:05pm". Returns "" for junk input. */
export function clockTime(when: string | number | Date): string {
  const d = new Date(when);
  if (!Number.isFinite(d.getTime())) return "";
  clockFormatter ??= new Intl.DateTimeFormat("en-GB", { timeZone: GAME_TIME_ZONE, hour: "numeric", minute: "2-digit", hourCycle: "h23" });
  const [hours, minutes] = clockFormatter.format(d).split(":");
  return `${Number(hours) % 12 || 12}:${minutes}${Number(hours) >= 12 ? "pm" : "am"}`;
}

/** "24 Dec, 7:30pm", with the year if it isn't this one. Returns "" for junk input. */
export function dayAndTime(when: string | number | Date, now: Date = new Date()): string {
  const d = new Date(when);
  const time = clockTime(d);
  return time && `${formatGameDate(d, { year: gameDateKey(d).slice(0, 4) !== gameDateKey(now).slice(0, 4) })}, ${time}`;
}

let londonClockFormatter: Intl.DateTimeFormat | null = null;

/** Milliseconds London is ahead of UTC at this instant (0 in GMT, 3600000 in BST). */
function londonOffsetMs(instantMs: number): number {
  londonClockFormatter ??= new Intl.DateTimeFormat("en-GB", {
    timeZone: GAME_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  const parts = londonClockFormatter.formatToParts(new Date(instantMs));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const wallAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  // Drop the sub-second part of the input so the difference is a whole offset.
  return wallAsUtc - Math.floor(instantMs / 1000) * 1000;
}

/**
 * The instant at which London's wall clock reads `hour:minute` on the given
 * calendar day, correct on both sides of the BST/GMT changeovers (20:00 on
 * 28 Mar 2026 is 20:00Z, on 29 Mar it is 19:00Z). Use it to turn a picked
 * date into a `played_at` that reads back as the same London day everywhere,
 * whatever time zone the editing device is in.
 */
export function londonWallTimeToDate(
  day: GameCalendarDate,
  hour = 20,
  minute = 0,
): Date {
  const wallAsUtc = Date.UTC(day.year, day.month - 1, day.day, hour, minute);
  let instant = wallAsUtc - londonOffsetMs(wallAsUtc);
  // The offset at the first guess can be the other side of a changeover;
  // re-read it at the corrected instant.
  instant = wallAsUtc - londonOffsetMs(instant);
  return new Date(instant);
}

/** When a night in the calendar starts: "2027-01-29" and "19:30:00", by the UK clock. */
export function nightStarts(date: string, startTime: string): Date {
  const [hour, minute] = startTime.split(":").map(Number);
  return londonWallTimeToDate(parseGameDate(date)!, hour, minute);
}

// ---------------------------------------------------------------------------
// Durations
// ---------------------------------------------------------------------------

export function parseDurationMinutes(input: number | string | null | undefined): number | null {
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

/** "1st", "2nd", "11th". */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return n + (teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
}
