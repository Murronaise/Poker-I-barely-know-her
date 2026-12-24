// iCal feed of confirmed games. Subscribing friends drop the URL into
// their phone calendar; the next time their device syncs they see every
// upcoming session.
//
// Toby's group is open to look at, so its feed is too (app/api/calendar.ics).
// Any other group's goes by each member's own address (calendar-link.ts).
//
// "Confirmed" means either a poll with status='confirmed' AND a
// confirmed_option_id, or a date the admin locked in on the year-round
// calendar ("Confirm this date", recorded as a push_sends "game-confirmed"
// row with ref = YYYY-MM-DD; see /api/push/game-confirmed). Historical (already-played) games are also folded
// in so users can scroll back through their own calendar to see when
// past sessions happened.

// SERVER ONLY.

import { venueHere } from "@/lib/groups/settings";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { withGroup } from "@/lib/groups/now";
import { createGroupClient, GROUP_ONE } from "@/lib/groups/service";
import { fetchPushSendRefs } from "@/lib/push-sends";
import { gameDateKey } from "@/lib/format";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { withGuests } from "@/lib/guests";
import { formatMoney } from "@/lib/money";
import type { HistoricalGame } from "@/lib/historical-games";
import { foldIcsLine as foldLine } from "@/lib/ics-fold";

const CRLF = "\r\n";

/** Start time used when a confirmed calendar date has no time recorded. */
const DEFAULT_START_TIME = "19:30:00";

/**
 * How far back the historical all-day VEVENTs go. `fetchEffectiveGames`
 * returns every finished game the app has ever recorded, with no limit, so
 * without a cap this feed only grows — every subscriber's calendar app has
 * to keep re-syncing an ever-larger file for sessions from years ago. 12
 * months is enough to "scroll back and see last season" without unbounded
 * growth. This only trims which games get an historical VEVENT *emitted*;
 * it must NOT shrink the `games` list used above to build `playedDates` —
 * that dedup set has to cover every played game, including ones older than
 * this window, so that a stale "confirmed" push for a date played 11+
 * months ago is still correctly suppressed (see the loop below).
 */
const HISTORICAL_EVENT_WINDOW_DAYS = 365;

function icsEscape(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Emit "floating" local-time DTSTART (no `Z` suffix, no TZID). Every
 * RFC-5545 client interprets this as wall-clock time in the user's
 * local timezone — which is exactly what the user typed when they
 * set up the poll. The previous UTC conversion relied on the cron
 * server's timezone, which on Vercel is UTC, so a "19:30" entry
 * ended up appearing 1h late in the UK during BST.
 */
function toIcsLocalDateTime(date: string, time: string): string {
  const [hh, mm, ss = "0"] = time.split(":");
  const safeHh = hh.padStart(2, "0");
  const safeMm = mm.padStart(2, "0");
  const safeSs = ss.padStart(2, "0");
  // YYYYMMDDTHHMMSS — no Z, no TZID. Floating local time.
  return `${date.replaceAll("-", "")}T${safeHh}${safeMm}${safeSs}`;
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

/** Convert "Mon DD, YYYY" → an all-day DTSTART in UTC date form. Used for
 *  historical games where we only know the day, not the time. */
function dateOnlyToIcs(humanDate: string): string | null {
  const d = new Date(humanDate);
  if (!Number.isFinite(d.getTime())) return null;
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

/** A feed missing nights would delete them from phones, so say "try later". */
function unavailable(reason: string): NextResponse {
  console.warn(`[calendar.ics] ${reason}`);
  return new NextResponse("Calendar temporarily unavailable", {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * One group's nights, for a calendar app. `sb` reads what whoever's asking may
 * see; the nights that are locked in need the server's own client, kept to the group.
 */
export const groupCalendar = (sb: SupabaseClient, group: { id: string; name: string }, onlyTheirs: boolean): Promise<NextResponse> =>
  withGroup(group.id, () => calendar(sb, group, onlyTheirs));

async function calendar(sb: SupabaseClient, group: { id: string; name: string }, onlyTheirs: boolean): Promise<NextResponse> {
  // Two groups can play on the same date, and a calendar app keeps one of each id.
  // Toby's keep the ones they've always had, or everybody's would double up.
  const isOne = group.id === GROUP_ONE;
  const ours = isOne ? "" : `-${group.id}`;

  // Confirmed upcoming + recent polls. We pull the joined option for the
  // start time + label.
  const { data: polls, error: pollsErr } = await sb
    .from("polls")
    .select("id, status, confirmed_option_id, notes, weekend_start_date")
    .eq("status", "confirmed");
  if (pollsErr) return unavailable(`polls read failed: ${pollsErr.message}`);

  const optionIds = (polls ?? [])
    .map((p: { confirmed_option_id: string | null }) => p.confirmed_option_id)
    .filter((id: string | null): id is string => Boolean(id));

  const optionsById = new Map<
    string,
    { id: string; poll_id: string; game_date: string; start_time: string; label: string }
  >();
  if (optionIds.length > 0) {
    const { data: opts, error: optsErr } = await sb
      .from("poll_options")
      .select("id, poll_id, game_date, start_time, label")
      .in("id", optionIds);
    if (optsErr) return unavailable(`poll options read failed: ${optsErr.message}`);
    (opts ?? []).forEach((o: {
      id: string;
      poll_id: string;
      game_date: string;
      start_time: string;
      label: string;
    }) => {
      optionsById.set(o.id, o);
    });
  }

  const now = new Date();
  const dtstamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const historicalCutoff = new Date(now.getTime() - HISTORICAL_EVENT_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const historicalCutoffKey = `${historicalCutoff.getUTCFullYear()}-${pad(historicalCutoff.getUTCMonth() + 1)}-${pad(historicalCutoff.getUTCDate())}`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Poker Tracker//Calendar Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    foldLine(`X-WR-CALNAME:${icsEscape(isOne ? "Poker nights" : group.name)}`),
    "X-WR-TIMEZONE:Europe/London",
  ];

  /** Timed 4-hour event starting at a floating local date + time. */
  function pushTimedEvent(
    uid: string,
    date: string,
    startTime: string,
    summary: string,
    description?: string | null,
  ) {
    // Floating local DTSTART — see toIcsLocalDateTime comment for why.
    const dtstart = toIcsLocalDateTime(date, startTime);
    // Default 4-hour block — actual duration emerges once the game is logged.
    // Add 4h to the same floating time without going through Date.UTC, so
    // a BST start of 19:30 stays a BST end of 23:30 in the user's calendar.
    const [hh, mm] = startTime.split(":").map((n) => parseInt(n, 10));
    const endHour = (hh + 4) % 24;
    const dayCarry = Math.floor((hh + 4) / 24);
    const endDateParts = date.split("-").map((n) => parseInt(n, 10));
    // Walk the date forward by `dayCarry` days when the end time crosses midnight.
    const endJsDate = new Date(Date.UTC(endDateParts[0], endDateParts[1] - 1, endDateParts[2] + dayCarry));
    const dtend = toIcsLocalDateTime(
      `${endJsDate.getUTCFullYear()}-${pad(endJsDate.getUTCMonth() + 1)}-${pad(endJsDate.getUTCDate())}`,
      `${pad(endHour)}:${pad(mm)}:00`,
    );

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}${ours}@poker-tracker`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART:${dtstart}`);
    lines.push(`DTEND:${dtend}`);
    // No persisted per-event revision counter, so every regeneration of
    // this feed re-emits SEQUENCE:0 — this satisfies strict clients
    // (Outlook included) that expect the property to be present at all,
    // but it doesn't give real update-detection across edits to an
    // already-synced event. That would need a stored counter per event,
    // which is out of scope here.
    lines.push("SEQUENCE:0");
    lines.push(foldLine(`SUMMARY:${icsEscape(summary)}`));
    lines.push(foldLine(`LOCATION:${icsEscape(venueHere())}`));
    if (description) lines.push(foldLine(`DESCRIPTION:${icsEscape(description)}`));
    lines.push("END:VEVENT");
  }

  // Dates already played get an all-day "historical" event below; a
  // confirmed date that has since been played is left to that one.
  // Strict: the soft version falls back to the few built-in games, which would
  // take every other night out of people's calendars.
  let games: HistoricalGame[];
  try {
    games = await fetchEffectiveGamesOrThrow(sb);
  } catch (err) {
    return unavailable(`games read failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  const playedDates = new Set(games.map((g) => gameDateKey(g.playedAt ?? g.date)));
  const emittedDates = new Set<string>();

  // Future / confirmed games (one-off polls).
  for (const poll of polls ?? []) {
    if (!poll.confirmed_option_id) continue;
    const opt = optionsById.get(poll.confirmed_option_id);
    if (!opt || playedDates.has(opt.game_date)) continue;
    emittedDates.add(opt.game_date);
    pushTimedEvent(
      `poker-poll-${poll.id}`,
      opt.game_date,
      opt.start_time,
      isOne ? opt.label || "Poker night" : `${group.name}: poker night`,
      poll.notes,
    );
  }

  // Dates locked in on the year-round calendar. push_sends is service-role
  // only, so read it with the service client.
  try {
    const service = createGroupClient(group.id);
    const confirmed = await fetchPushSendRefs(service, "game-confirmed");
    if (confirmed.error) return unavailable(`confirmed dates read failed: ${confirmed.error}`);
    const dates = Array.from(confirmed.refs)
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .filter((d) => !emittedDates.has(d) && !playedDates.has(d))
      .sort();
    if (dates.length > 0) {
      const { data: opts } = await sb
        .from("poll_options")
        .select("game_date, start_time")
        .in("game_date", dates);
      const startByDate = new Map<string, string>();
      (opts ?? []).forEach((o: { game_date: string; start_time: string | null }) => {
        if (o.start_time && !startByDate.has(o.game_date)) startByDate.set(o.game_date, o.start_time);
      });
      for (const date of dates) {
        pushTimedEvent(
          `poker-confirmed-${date}`,
          date,
          startByDate.get(date) ?? DEFAULT_START_TIME,
          isOne ? "Poker night (confirmed)" : `${group.name}: poker night`,
        );
      }
    }
  } catch (err) {
    return unavailable(`couldn't read confirmed dates: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Historical (already-played) sessions — emitted as all-day events so the
  // calendar shows what happened without claiming a specific time. Capped
  // to the last HISTORICAL_EVENT_WINDOW_DAYS (see comment on that constant)
  // — `games` itself is NOT filtered (playedDates/emittedDates above still
  // see every game), only which ones get a VEVENT emitted here.
  for (const g of games) {
    const key = gameDateKey(g.playedAt ?? g.date);
    if (key && key < historicalCutoffKey) continue;
    const start = dateOnlyToIcs(g.date);
    if (!start) continue;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:poker-historical-${g.id}${ours}@poker-tracker`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART;VALUE=DATE:${start}`);
    // See the SEQUENCE comment in pushTimedEvent above — same limitation.
    lines.push("SEQUENCE:0");
    lines.push(foldLine(`SUMMARY:${icsEscape(`${isOne ? "Poker" : group.name}: ${withGuests(g).players.length} players · ${formatMoney(g.totalPot)}`)}`));
    lines.push(foldLine(`LOCATION:${icsEscape(g.location)}`));
    lines.push(foldLine(`DESCRIPTION:${icsEscape([g.duration && `Lasted ${g.duration}`, g.blinds && `blinds ${g.blinds}`].filter(Boolean).join(", "))}`));
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");

  return new NextResponse(lines.join(CRLF) + CRLF, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": onlyTheirs ? "private, no-store" : "public, max-age=300, s-maxage=300",
      "Content-Disposition": 'inline; filename="poker.ics"',
    },
  });
}
