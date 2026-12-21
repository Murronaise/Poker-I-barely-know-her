// POST /api/polls/initialize-calendar
//
// Initializes the yearly calendar for the given year.
// Creates a single "Yearly Calendar" poll in the database and pre-populates
// all weekends (Fri, Sat, Sun) and UK bank holidays as poll options.
//
// Auth: requires a signed-in admin.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { toIsoDate } from "@/lib/bank-holidays";
import { insertYearlyCalendarPoll } from "@/lib/yearly-calendar-poll";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const userClient = await createSupabaseServerClient();
  const { data: authData } = await userClient.auth.getUser();
  const user = authData.user;
  
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });
  }
  const admin = await isAdminDb(userClient, user.email);
  if (!admin) {
    return NextResponse.json({ ok: false, error: "admin only" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { year?: number };
  const year = body.year ?? new Date().getFullYear();

  const sb = createSupabaseServiceClient();

  // Check if calendar already initialized
  const weekendStartIso = `${year}-01-01`;
  const { data: existing } = await sb
    .from("polls")
    .select("id")
    .eq("weekend_start_date", weekendStartIso)
    .limit(1);

  if (existing && existing.length > 0) {
    return NextResponse.json({ ok: true, created: false, pollId: existing[0].id });
  }

  // Fetch UK Bank holidays. Without them the holiday-eve nights would be
  // silently missing from the year, so fail before writing anything.
  const bankHolidays = new Map<string, string>();
  try {
    const res = await fetch("https://www.gov.uk/bank-holidays.json", {
      next: { revalidate: 60 * 60 * 24 },
    });
    if (res.ok) {
      const data = await res.json();
      const division = data["england-and-wales"];
      if (division && division.events) {
        for (const ev of division.events) {
          bankHolidays.set(ev.date, ev.title);
        }
      }
    }
  } catch (err) {
    console.error("[initialize-calendar] failed to load gov.uk feed", err);
  }
  if (bankHolidays.size === 0) {
    return NextResponse.json(
      { ok: false, error: "couldn't load UK bank holidays, try again shortly" },
      { status: 502 },
    );
  }

  // Create the poll. If a concurrent request beat us to it (unique violation
  // once 20261214_polls_weekend_start_unique.sql is applied), answer the same
  // way as the "already initialized" check above.
  const insertResult = await insertYearlyCalendarPoll(sb, {
    weekend_start_date: weekendStartIso,
    status: "open",
    created_by: user.id,
    notes: `Yearly Calendar ${year}`,
    min_players: 4,
  });

  if (insertResult.kind === "exists") {
    return NextResponse.json({ ok: true, created: false, pollId: insertResult.pollId });
  }
  if (insertResult.kind === "error") {
    return NextResponse.json(
      { ok: false, error: insertResult.message },
      { status: 500 }
    );
  }
  const insertedPoll = { id: insertResult.pollId };

  // Generate all playable days: Fri, Sat, always, plus any day (Sun-Thu)
  // whose following day is a bank holiday — not just Sunday-before-a-Monday.
  // Most UK bank holidays are Mondays (so this is usually a Sunday), but
  // Christmas Day / Boxing Day / New Year's Day can land on any weekday, and
  // a substitute-day holiday can follow another holiday (e.g. 2027: Christmas
  // Day substitute Mon 27th, Boxing Day substitute Tue 28th — the 27th's own
  // eve, Mon the 27th night itself, needs the 28th check to show up).
  const optionRows = [];
  const start = new Date(year, 0, 1);
  const end = new Date(year, 11, 31);
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = toIsoDate(d);
    const dow = d.getDay();
    const isFri = dow === 5;
    const isSat = dow === 6;

    const nextDay = new Date(d);
    nextDay.setDate(nextDay.getDate() + 1);
    const nextIso = toIsoDate(nextDay);
    // Fri/Sat nights don't need the holiday-eve explanation — the next day
    // (Sat/Sun) is never a workday anyway, so only flag it for the rest.
    const holidayEve = !isFri && !isSat ? bankHolidays.get(nextIso) : null;

    if (isFri || isSat || holidayEve) {
      let label = "";
      if (holidayEve) {
        label = `${dayNames[dow]} (${holidayEve} ${dayNames[(dow + 1) % 7].slice(0, 3)})`;
      } else {
        label = isFri ? "Friday" : "Saturday";
      }

      optionRows.push({
        poll_id: insertedPoll.id,
        game_date: iso,
        start_time: "19:30:00",
        label,
        is_bank_holiday: !!holidayEve,
      });
    }
  }

  // Batch insert options
  const chunkSize = 100;
  for (let i = 0; i < optionRows.length; i += chunkSize) {
    const chunk = optionRows.slice(i, i + chunkSize);
    const { error: optsErr } = await sb.from("poll_options").insert(chunk);
    if (optsErr) {
      console.error("[initialize-calendar] error inserting options chunk:", optsErr);
      // A half-filled year would count as "already initialised" on a retry, so
      // remove the poll (its options and any votes cascade with it).
      const { error: delErr } = await sb.from("polls").delete().eq("id", insertedPoll.id);
      if (delErr) console.error("[initialize-calendar] couldn't remove the partial calendar:", delErr);
      return NextResponse.json(
        {
          ok: false,
          error: `couldn't add the calendar dates: ${optsErr.message}${
            delErr ? ` (and the partial calendar couldn't be removed: ${delErr.message})` : ""
          }`,
        },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({
    ok: true,
    created: true,
    pollId: insertedPoll.id,
    optionCount: optionRows.length,
  });
}
