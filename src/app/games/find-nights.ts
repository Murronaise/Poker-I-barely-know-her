import { formatGameDate, gameDateKey } from "@/lib/format";
import { withGuests } from "@/lib/guests";
import { pointsNightDate } from "@/lib/points-night";
import { nightId, type Night } from "@/components/vault/NightBoxes";

export const nightKey = (n: Night): string => ("game" in n ? gameDateKey(n.game.date) : pointsNightDate(n.night));

/** The years with a night in them, newest first. */
export const yearsOf = (nights: readonly Night[]): string[] =>
  [...new Set(nights.map((n) => nightKey(n).slice(0, 4)).filter(Boolean))].sort().reverse();

/** Nights matching a date, a place or anybody who was there, one-night guests included. */
export function findNights(nights: readonly Night[], words: string, onlyUnsettled?: ReadonlySet<string>): Night[] {
  const q = words.trim().toLowerCase();
  return nights.filter((n) => {
    if (onlyUnsettled && !onlyUnsettled.has(nightId(n))) return false;
    if (!q) return true;
    const [players, place, written] =
      "game" in n ? [withGuests(n.game).players, n.game.location, n.game.date] : [n.night.players, n.night.location, ""];
    return [written, formatGameDate(nightKey(n), { weekday: true }), place ?? "", ...players.map((p) => p.name)].some((t) => t.toLowerCase().includes(q));
  });
}
