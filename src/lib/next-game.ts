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
