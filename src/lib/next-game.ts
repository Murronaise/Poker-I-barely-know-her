// Which calendar night the home hero shows (pure, no I/O).

/**
 * The upcoming options (today onwards, soonest first) and the first of them
 * that is actually confirmed: its date is locked in, or a poll names it as its
 * confirmed option.
 */
export function pickNextGame<T extends { id: string; game_date: string }>(
  options: readonly T[],
  confirmedDates: ReadonlySet<string>,
  confirmedOptionIds: ReadonlySet<string | null | undefined>,
  todayIso: string,
): { upcoming: T[]; confirmed: T | undefined } {
  const upcoming = options
    .filter((o) => o.game_date >= todayIso)
    .sort((a, b) => a.game_date.localeCompare(b.game_date));
  const confirmed = upcoming.find(
    (o) => confirmedDates.has(o.game_date) || confirmedOptionIds.has(o.id),
  );
  return { upcoming, confirmed };
}

/** How far off a night is, in the words people use: "Tonight", "Tomorrow", "In 5 days", "In 3 weeks". */
export function nightCountdown(nightIso: string, todayIso: string): string {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  const days = Math.round(day(nightIso) - day(todayIso));
  if (days <= 0) return "Tonight";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  return `In ${Math.round(days / 7)} weeks`;
}
