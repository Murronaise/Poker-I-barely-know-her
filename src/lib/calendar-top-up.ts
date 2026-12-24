// Adds any night missing from the yearly polls that are already set up. A year
// is filled in once, so without this a bank holiday that's announced later (or
// that we got wrong) never makes it onto the calendar. Only ever adds: a night
// people may have voted on is never taken away.

import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysIso } from "@/lib/auto-confirm";
import { loadBankHolidays } from "@/lib/bank-holidays";
import { settingsHere } from "@/lib/groups/settings";
import { calendarNights } from "@/lib/calendar-nights";

/** Nobody can plan for a night that turns up the day before. */
const NOTICE_DAYS = 3;

export const NIGHT_START_TIME = "19:30:00";

export type TopUpResult = { added: string[]; skipped?: string; error?: string };

/** `today` is the UK calendar day, YYYY-MM-DD. Never throws. */
export async function topUpCalendars(sb: SupabaseClient, today: string): Promise<TopUpResult> {
  const added: string[] = [];
  try {
    const holidays = await loadBankHolidays();
    if (holidays.size === 0 && settingsHere().holidays !== "none") return { added, skipped: "bank holidays didn't load" };

    const from = addDaysIso(today, NOTICE_DAYS);
    const thisYear = Number(today.slice(0, 4));
    const { data: polls, error: pollsErr } = await sb
      .from("polls")
      .select("id, notes, weekend_start_date")
      .in("weekend_start_date", [`${thisYear}-01-01`, `${thisYear + 1}-01-01`]);
    if (pollsErr) throw new Error(`calendars: ${pollsErr.message}`);

    for (const poll of (polls ?? []) as { id: string; notes: string | null; weekend_start_date: string }[]) {
      if (!poll.notes?.includes("Yearly Calendar")) continue;
      const { data: options, error: optionsErr } = await sb
        .from("poll_options")
        .select("game_date")
        .eq("poll_id", poll.id)
        .gte("game_date", from);
      if (optionsErr) throw new Error(`nights: ${optionsErr.message}`);
      const have = new Set(((options ?? []) as { game_date: string }[]).map((o) => o.game_date));
      const missing = calendarNights(Number(poll.weekend_start_date.slice(0, 4)), holidays).filter(
        (n) => n.game_date >= from && !have.has(n.game_date),
      );
      if (missing.length === 0) continue;
      const { error: insertErr } = await sb.from("poll_options").upsert(
        missing.map((n) => ({ poll_id: poll.id, start_time: NIGHT_START_TIME, ...n })),
        { onConflict: "poll_id,game_date", ignoreDuplicates: true },
      );
      if (insertErr) throw new Error(`adding nights: ${insertErr.message}`);
      added.push(...missing.map((n) => n.game_date));
    }
    return { added };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[calendar-top-up] failed", err);
    return { added, error };
  }
}
