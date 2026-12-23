// The words on a "Next nights" card, kept apart from the component so every
// case can be tested without rendering it.

import { nameNights } from "@/lib/playable-weekends";
import type { PollOption } from "@/lib/polls";

/**
 * The one line under a weekend's nights. `leaders` are the nights level at the
 * top, and `yes` is how many are in for each, or for the locked night if there
 * is one. That beats the vote count: once it's on, who leads no longer matters.
 */
export function weekendLine(
  confirmed: PollOption | null,
  leaders: readonly PollOption[],
  yes: number,
  quorum: number,
): string {
  const short = quorum - yes;
  if (confirmed) return `${nameNights([confirmed])}'s locked in${short > 0 ? `, needs ${short} more` : ""}`;
  if (leaders.length === 0) return "No one's in yet. Be the first.";
  const names = nameNights(leaders);
  if (leaders.length === 1) return short <= 0 ? `${names} has enough players` : `${names} leads, needs ${short} more`;
  return short <= 0 ? `${names} have enough players` : `${names} are level, ${short} more needed`;
}
