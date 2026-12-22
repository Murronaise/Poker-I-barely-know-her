// The nights the yearly poll offers: every Friday and Saturday, plus any other
// night with a bank holiday the day after. Pure, no I/O.

import { toIsoDate } from "@/lib/bank-holidays";

export type CalendarNight = { game_date: string; label: string; is_bank_holiday: boolean };

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Not only Sundays before a Monday: Christmas and New Year can land on any
 * weekday, and a substitute day can follow another holiday. Fridays and
 * Saturdays are on offer anyway, so they aren't marked.
 */
export function calendarNights(year: number, holidays: ReadonlyMap<string, string>): CalendarNight[] {
  const nights: CalendarNight[] = [];
  for (const d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    const day = DAYS[d.getDay()];
    if (day === "Friday" || day === "Saturday") {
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
