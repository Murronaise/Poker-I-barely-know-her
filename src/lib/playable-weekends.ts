// The nights the group would really play. The calendar offers every Friday
// and Saturday of the year (plus bank-holiday eves), but the group only plays
// the first or last weekend of a month, so this picks those out. Used by the
// "Next nights" list on Polls and the hero on Home.

import {
  fridayOf,
  upcomingFirstAndLastWeekends,
  type OptionTally,
  type PollOption,
} from "@/lib/polls";

export type PlayableWeekend = {
  /** The weekend's Friday, YYYY-MM-DD. */
  fridayIso: string;
  position: "first" | "last";
  /** e.g. "December 2026": the month the Friday falls in. */
  monthLabel: string;
  /** Nights still to come, in date order. Never empty. */
  nights: PollOption[];
};

function iso(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function shifted(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

/**
 * The next `count` first/last weekends with a night still to come. `today` is
 * the UK calendar day (todayUk()). A weekend runs Thursday to Monday: only
 * Fridays, Saturdays and bank-holiday eves exist as options, so the extra days
 * just catch nights like Christmas Eve or a Sunday before a bank holiday.
 */
export function playableWeekends(
  options: readonly PollOption[],
  today: Date,
  count = 3,
): PlayableWeekend[] {
  const todayIso = iso(today);
  // From this weekend's Friday, so Saturday doesn't skip the weekend we're in.
  // One spare slot, in case that weekend's nights have all been and gone.
  return upcomingFirstAndLastWeekends(fridayOf(today), count + 1)
    .map((slot) => {
      const from = iso(shifted(slot.friday, -1));
      const to = iso(shifted(slot.friday, 3));
      return {
        fridayIso: iso(slot.friday),
        position: slot.position,
        monthLabel: slot.monthLabel,
        nights: options
          .filter((o) => o.game_date >= from && o.game_date <= to && o.game_date >= todayIso)
          .sort((a, b) => a.game_date.localeCompare(b.game_date)),
      };
    })
    .filter((w) => w.nights.length > 0)
    .slice(0, count);
}

/** The night with the most "in" votes (then maybes, then the earliest), or null if nobody is in for any. */
export function frontRunner(
  nights: readonly PollOption[],
  tallies: ReadonlyMap<string, OptionTally>,
): PollOption | null {
  let best: PollOption | null = null;
  const score = (o: PollOption) => [tallies.get(o.id)?.yes ?? 0, tallies.get(o.id)?.maybe ?? 0];
  for (const night of nights) {
    const [yes, maybe] = score(night);
    if (yes === 0) continue;
    if (best) {
      const [bestYes, bestMaybe] = score(best);
      const behind = yes < bestYes || (yes === bestYes && maybe < bestMaybe);
      const level = yes === bestYes && maybe === bestMaybe;
      if (behind || (level && night.game_date >= best.game_date)) continue;
    }
    best = night;
  }
  return best;
}
