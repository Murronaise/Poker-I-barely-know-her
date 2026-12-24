// The nights the group would really play. The calendar offers every one of its
// days in the year (plus bank-holiday eves), but Toby's group only plays the
// first or last weekend of a month, so this picks those out. Used by the
// "Next nights" list on Polls and the hero on Home.

import { settingsHere, type GroupSettings } from "@/lib/groups/settings";
import {
  upcomingFirstAndLastWeekends,
  upcomingWeekends,
  type OptionTally,
  type PollOption,
} from "@/lib/polls";

export type PlayableWeekend = {
  /** The weekend's Friday, YYYY-MM-DD. */
  fridayIso: string;
  position: "first" | "last" | null;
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
  { weeks, days }: Pick<GroupSettings, "weeks" | "days"> = settingsHere(),
): PlayableWeekend[] {
  const upcoming = weeks === "every" ? upcomingWeekends : upcomingFirstAndLastWeekends;
  // A group that plays on a Tuesday or Wednesday: that whole week goes with its Friday.
  const start = days.includes(2) || days.includes(3) ? -3 : -1;
  const todayIso = iso(today);
  // Look back as far as a weekend reaches (its Friday is three days before a
  // Monday night), so the weekend we're in still counts. One spare slot, in
  // case that weekend's nights have all been and gone.
  return upcoming(shifted(today, -3), count + 1)
    .map((slot) => {
      const from = iso(shifted(slot.friday, start));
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

/**
 * The night with the most people in, or several if they're level, in date
 * order. Empty when nobody's in for any of them. Maybes don't break a tie:
 * saying one night "leads" when both have the same number in would be wrong.
 */
export function frontRunners(
  nights: readonly PollOption[],
  tallies: ReadonlyMap<string, OptionTally>,
): PollOption[] {
  const yes = (o: PollOption) => tallies.get(o.id)?.yes ?? 0;
  const top = Math.max(0, ...nights.map(yes));
  if (top === 0) return [];
  return nights.filter((n) => yes(n) === top).sort((a, b) => a.game_date.localeCompare(b.game_date));
}

/** The weekend holding the best-supported night (the earlier one if they're level), or null with no votes at all. */
export function leadingWeekend(
  weekends: readonly PlayableWeekend[],
  tallies: ReadonlyMap<string, OptionTally>,
): PlayableWeekend | null {
  const lead = frontRunners(weekends.flatMap((w) => w.nights), tallies)[0];
  return lead ? (weekends.find((w) => w.nights.includes(lead)) ?? null) : null;
}

/** "Friday" / "Friday and Saturday" / "Friday, Saturday and Sunday" (or "Fri or Sat" with short names and "or"). */
export function nameNights(
  nights: readonly PollOption[],
  { weekday = "long", joiner = "and" }: { weekday?: "long" | "short"; joiner?: "and" | "or" } = {},
): string {
  const names = nights.map((n) => new Date(n.game_date + "T00:00:00").toLocaleDateString("en-GB", { weekday }));
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${joiner} ${names[names.length - 1]}`;
}
