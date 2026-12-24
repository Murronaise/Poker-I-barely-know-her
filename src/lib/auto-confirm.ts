// Auto-confirm rule for the year-round calendar poll (pure, no I/O).
//
// A calendar date that is within the next AUTO_CONFIRM_WINDOW_DAYS days (UK
// date, today included) and has at least `threshold` players saying yes is
// locked in automatically by the daily poll-housekeeping cron, exactly as if
// the admin had pressed "Confirm this date" (see src/lib/game-confirm.ts).
//
// Only ONE night per game weekend (Thu-Mon) is ever confirmed:
// a weekend that already has a confirmed night is skipped, and otherwise the
// night with the most yes votes wins (ties: the later night — answered I7).
//
// A date an admin cancelled is never picked again; other nights of that
// weekend still can be.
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
 * The game weekend a date belongs to, as its Friday (YYYY-MM-DD).
 * Thursday (only a night when the Friday's a bank holiday, like New Year's Day)
 * to Monday all share the Friday's weekend, the same span the polls page
 * (playable-weekends.ts) and the weekend reminder (rsvp-reminders.ts) use.
 * Tuesdays and Wednesdays are their own group (the date itself).
 */
export function weekendKeyOf(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun
  if (dow === 6) return addDaysIso(iso, -1);
  if (dow === 0) return addDaysIso(iso, -2);
  if (dow === 1) return addDaysIso(iso, -3);
  if (dow === 4) return addDaysIso(iso, 1);
  return iso; // Fri = itself; Tue and Wed = own group
}

/**
 * Which calendar dates should be confirmed now: at most ONE per weekend.
 *
 * `today` is the UK date (todayIsoLondon). `confirmedDates` holds dates that
 * are already confirmed (manually or automatically); it should include the
 * dates of the whole weekend, including days before `today`. A weekend with
 * any confirmed date is skipped. Otherwise the night with the most yes votes
 * wins (see below for a tie), and it is returned only if it has
 * at least `threshold` yes votes and falls inside the window
 * (today .. today + windowDays). Nights before `today` are never candidates.
 * If the best night of a weekend is still beyond the window it waits for a
 * later run (the lower-voted night in the window is NOT confirmed instead).
 * A tie picks the LATER night (Toby's answer to I7). Sorted by date.
 */
export function selectAutoConfirmDates(input: {
  options: readonly AutoConfirmOption[];
  rsvps: readonly AutoConfirmRsvp[];
  confirmedDates: ReadonlySet<string>;
  /** Dates an admin cancelled: not candidates (their weekend still is). */
  cancelledDates?: ReadonlySet<string>;
  today: string;
  threshold: number;
  windowDays?: number;
}): AutoConfirmPick[] {
  const { options, rsvps, confirmedDates, today, threshold } = input;
  const cutoff = addDaysIso(today, input.windowDays ?? AUTO_CONFIRM_WINDOW_DAYS);

  // Weekends that already have a confirmed night.
  const confirmedWeekends = new Set<string>();
  for (const date of confirmedDates) confirmedWeekends.add(weekendKeyOf(date));

  // Candidate nights: today or later (anything beyond the window is kept so
  // it can outrank a night inside it).
  const dateByOption = new Map<string, string>();
  const firstOptionByDate = new Map<string, string>();
  for (const o of options) {
    if (o.game_date < today) continue;
    if (confirmedDates.has(o.game_date)) continue;
    if (input.cancelledDates?.has(o.game_date)) continue;
    if (confirmedWeekends.has(weekendKeyOf(o.game_date))) continue;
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

  // Best night per weekend: most yes, then the later date (I7).
  const bestByWeekend = new Map<string, AutoConfirmPick>();
  for (const [date, optionId] of firstOptionByDate) {
    const yes = yesByDate.get(date)?.size ?? 0;
    const key = weekendKeyOf(date);
    const best = bestByWeekend.get(key);
    if (!best || yes > best.yes || (yes === best.yes && date > best.date)) {
      bestByWeekend.set(key, { optionId, date, yes });
    }
  }

  const picks: AutoConfirmPick[] = [];
  for (const pick of bestByWeekend.values()) {
    if (pick.yes >= threshold && pick.date <= cutoff) picks.push(pick);
  }
  return picks.sort((a, b) => a.date.localeCompare(b.date));
}
