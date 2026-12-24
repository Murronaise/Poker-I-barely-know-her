// The nights the yearly poll offers: the group's own (every Friday and Saturday
// unless they say otherwise), plus any other night with a bank holiday the day
// after. No I/O.

import { toIsoDate } from "@/lib/bank-holidays";
import { settingsHere } from "@/lib/groups/settings";

export type CalendarNight = { game_date: string; label: string; is_bank_holiday: boolean };

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Not only Sundays before a Monday: Christmas and New Year can land on any
 * weekday, and a substitute day can follow another holiday. The usual
 * nights are on offer anyway, so they aren't marked.
 */
export function calendarNights(year: number, holidays: ReadonlyMap<string, string>, days: readonly number[] = settingsHere().days): CalendarNight[] {
  const nights: CalendarNight[] = [];
  for (const d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    const day = DAYS[d.getDay()];
    if (days.includes(d.getDay())) {
      nights.push({ game_date: toIsoDate(d), label: day, is_bank_holiday: false });
      continue;
    }
    const next = new Date(d);
    next.setDate(next.getDate() + 1);
    if (!holidays.has(toIsoDate(next))) continue;
    nights.push({
      game_date: toIsoDate(d),
      label: `${day} (bank holiday ${DAYS[next.getDay()]})`,
      is_bank_holiday: true,
    });
  }
  return nights;
}
