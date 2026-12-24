// How a group's nights are put into words, on its card and at its door.

import type { Weeks } from "./settings";

export const DAYS: readonly [number, string, string][] = [
  [1, "Mon", "Mondays"], [2, "Tue", "Tuesdays"], [3, "Wed", "Wednesdays"], [4, "Thu", "Thursdays"],
  [5, "Fri", "Fridays"], [6, "Sat", "Saturdays"], [0, "Sun", "Sundays"],
];

/** "Fridays and Saturdays, every week" */
export function whenTheyPlay(picked: readonly number[], weeks: Weeks): string {
  const days = DAYS.filter(([n]) => picked.includes(n)).map(([, , name]) => name);
  const when = days.length === 7 ? "Any day" : days.length > 1 ? `${days.slice(0, -1).join(", ")} and ${days.at(-1)}` : (days[0] ?? "Any day");
  return `${when}, ${weeks === "every" ? "every week" : "first and last weekend"}`;
}

/** "Marcus, Dana, Tom and 3 more" */
export function whoPlays(names: readonly string[], most = 4): string {
  const shown = names.length <= most ? [...names] : [...names.slice(0, most - 1), `${names.length - most + 1} more`];
  return shown.length < 2 ? (shown[0] ?? "") : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

/** DA */
export const twoLetters = (name: string) => name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
