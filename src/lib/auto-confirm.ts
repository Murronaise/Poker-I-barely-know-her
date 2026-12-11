// Auto-confirm rule for the year-round calendar poll (pure, no I/O).
//
// A calendar date that is within the next AUTO_CONFIRM_WINDOW_DAYS days (UK
// date, today included) and has at least `threshold` players saying yes is
// locked in automatically by the daily poll-housekeeping cron, exactly as if
// the admin had pressed "Confirm this date" (see src/lib/game-confirm.ts).
//
// Yes voters are counted per date (unique users across every calendar option
// on that date), the same way the confirmation push counts "N playing".
// Maybe and no votes don't count.

export const AUTO_CONFIRM_WINDOW_DAYS = 7;

export type AutoConfirmOption = { id: string; game_date: string };
export type AutoConfirmRsvp = { poll_option_id: string; user_id: string; response: string };

export type AutoConfirmPick = {
  /** The option to confirm (the first one on that date, by id order given). */
  optionId: string;
  /** YYYY-MM-DD */
  date: string;
  yes: number;
};

/** "2026-12-28" + 7 → "2027-01-04". Pure calendar arithmetic, TZ-independent. */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Which calendar dates should be confirmed now. `today` is the UK date
 * (todayIsoLondon). Dates in `confirmedDates` are skipped. Sorted by date.
 */
export function selectAutoConfirmDates(input: {
  options: readonly AutoConfirmOption[];
  rsvps: readonly AutoConfirmRsvp[];
  confirmedDates: ReadonlySet<string>;
  today: string;
  threshold: number;
  windowDays?: number;
}): AutoConfirmPick[] {
  const { options, rsvps, confirmedDates, today, threshold } = input;
  const cutoff = addDaysIso(today, input.windowDays ?? AUTO_CONFIRM_WINDOW_DAYS);

  const dateByOption = new Map<string, string>();
  const firstOptionByDate = new Map<string, string>();
  for (const o of options) {
    if (o.game_date < today || o.game_date > cutoff) continue;
    if (confirmedDates.has(o.game_date)) continue;
    dateByOption.set(o.id, o.game_date);
    if (!firstOptionByDate.has(o.game_date)) firstOptionByDate.set(o.game_date, o.id);
  }

  const yesByDate = new Map<string, Set<string>>();
  for (const r of rsvps) {
    if (r.response !== "yes") continue;
    const date = dateByOption.get(r.poll_option_id);
    if (!date) continue;
    const set = yesByDate.get(date) ?? new Set<string>();
    set.add(r.user_id);
    yesByDate.set(date, set);
  }

  const picks: AutoConfirmPick[] = [];
  for (const [date, optionId] of firstOptionByDate) {
    const yes = yesByDate.get(date)?.size ?? 0;
    if (yes >= threshold) picks.push({ optionId, date, yes });
  }
  return picks.sort((a, b) => a.date.localeCompare(b.date));
}
