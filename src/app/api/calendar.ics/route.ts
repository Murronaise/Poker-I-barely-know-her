// iCal feed of confirmed games. Subscribing friends drop the URL into
// their phone calendar; the next time their device syncs they see every
// upcoming session.
//
// The feed is publicly readable — by design — so anyone with the URL can
// subscribe. The trade-off: it's not a secret-bearing URL. We could add a
// per-user token later; for a small home game it's fine.
//
// "Confirmed" means either a poll with status='confirmed' AND a
// confirmed_option_id, or a date the admin locked in on the year-round
// calendar ("Confirm this date", recorded as a push_sends "game-confirmed"
// row with ref = YYYY-MM-DD; see /api/push/game-confirmed). Historical (already-played) games are also folded
// in so users can scroll back through their own calendar to see when
// past sessions happened.

import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { fetchPushSendRefs } from "@/lib/push-sends";
import { gameDateKey } from "@/lib/format";
import { fetchEffectiveGames } from "@/lib/game-store";
import { DEFAULT_VENUE } from "@/lib/local-store";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

const CRLF = "\r\n";

/** Start time used when a confirmed calendar date has no time recorded. */
const DEFAULT_START_TIME = "19:30:00";

/** RFC 5545 line folding — long lines must wrap at 75 octets. */
function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const out: string[] = [];
  let remaining = line;
  while (remaining.length > 75) {
    out.push(remaining.slice(0, 75));
    remaining = " " + remaining.slice(75);
  }
  out.push(remaining);
  return out.join(CRLF);
}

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

export async function GET(): Promise<NextResponse> {
  const sb = await createSupabaseServerClient();

  // Confirmed upcoming + recent polls. We pull the joined option for the
  // start time + label.
  const { data: polls } = await sb
    .from("polls")
    .select("id, status, confirmed_option_id, notes, weekend_start_date")
    .eq("status", "confirmed");

  const optionIds = (polls ?? [])
    .map((p: { confirmed_option_id: string | null }) => p.confirmed_option_id)
    .filter((id: string | null): id is string => Boolean(id));

  const optionsById = new Map<
    string,
    { id: string; poll_id: string; game_date: string; start_time: string; label: string }
  >();
  if (optionIds.length > 0) {
    const { data: opts } = await sb
      .from("poll_options")
      .select("id, poll_id, game_date, start_time, label")
      .in("id", optionIds);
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

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Poker Tracker//Calendar Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Poker nights",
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
    lines.push(`UID:${uid}@poker-tracker`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART:${dtstart}`);
    lines.push(`DTEND:${dtend}`);
    lines.push(foldLine(`SUMMARY:${icsEscape(summary)}`));
    lines.push(foldLine(`LOCATION:${icsEscape(DEFAULT_VENUE)}`));
    if (description) lines.push(foldLine(`DESCRIPTION:${icsEscape(description)}`));
    lines.push("END:VEVENT");
  }

  // Dates already played get an all-day "historical" event below; a
  // confirmed date that has since been played is left to that one.
  const games = await fetchEffectiveGames(sb);
  const playedDates = new Set(games.map((g) => gameDateKey(g.playedAt ?? g.date)));
  const emittedDates = new Set<string>();

  // Future / confirmed games (one-off polls).
  for (const poll of polls ?? []) {
    if (!poll.confirmed_option_id) continue;
    const opt = optionsById.get(poll.confirmed_option_id);
    if (!opt) continue;
    emittedDates.add(opt.game_date);
    pushTimedEvent(
      `poker-poll-${poll.id}`,
      opt.game_date,
      opt.start_time,
      opt.label || "Poker night",
      poll.notes,
    );
  }

  // Dates locked in on the year-round calendar. push_sends is service-role
  // only, so read it with the service client; skip quietly if that isn't
  // configured or the table is missing.
  try {
    const service = createSupabaseServiceClient();
    const confirmed = await fetchPushSendRefs(service, "game-confirmed");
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
          "Poker night (confirmed)",
        );
      }
    }
  } catch (err) {
    console.warn("[calendar.ics] couldn't read confirmed dates", err);
  }

  // Historical (already-played) sessions — emitted as all-day events so the
  // calendar shows what happened without claiming a specific time.
  for (const g of games) {
    const start = dateOnlyToIcs(g.date);
    if (!start) continue;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:poker-historical-${g.id}@poker-tracker`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART;VALUE=DATE:${start}`);
    lines.push(foldLine(`SUMMARY:${icsEscape(`Poker — ${g.players.length} players · ${formatMoney(g.totalPot)}`)}`));
    lines.push(foldLine(`LOCATION:${icsEscape(g.location)}`));
    lines.push(foldLine(`DESCRIPTION:${icsEscape(`Duration ${g.duration} · Blinds ${g.blinds}`)}`));
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");

  return new NextResponse(lines.join(CRLF) + CRLF, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "Content-Disposition": 'inline; filename="poker.ics"',
    },
  });
}
