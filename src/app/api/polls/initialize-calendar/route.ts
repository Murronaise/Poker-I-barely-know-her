// POST /api/polls/initialize-calendar
//
// Initializes the yearly calendar for the given year.
// Creates a single "Yearly Calendar" poll in the database and pre-populates
// every Friday, Saturday and night before a bank holiday as poll options
// (src/lib/calendar-nights.ts). The daily cron adds any that turn up later.
//
// Auth: requires a signed-in admin.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { loadBankHolidays } from "@/lib/bank-holidays";
import { calendarNights } from "@/lib/calendar-nights";
import { NIGHT_START_TIME } from "@/lib/calendar-top-up";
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

  // Without the bank holidays the nights before them would be silently missing
  // from the year, so fail before writing anything.
  const bankHolidays = await loadBankHolidays();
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

  const optionRows = calendarNights(year, bankHolidays).map((night) => ({
    poll_id: insertedPoll.id,
    start_time: NIGHT_START_TIME,
    ...night,
  }));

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

  revalidateTag(NEXT_GAME_TAG, { expire: 0 });
  return NextResponse.json({
    ok: true,
    created: true,
    pollId: insertedPoll.id,
    optionCount: optionRows.length,
  });
}
