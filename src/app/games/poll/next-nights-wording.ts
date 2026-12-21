// The words on a "Next nights" card, kept apart from the component so every
// case can be tested without rendering it.

import type { OptionTally, PollOption } from "@/lib/polls";

export function weekdayName(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long" });
}

/**
 * The one line under a weekend's nights. A locked night beats the vote count:
 * once it's on, who leads no longer matters.
 */
export function weekendLine(
  confirmed: PollOption | null,
  leader: PollOption | null,
  tallies: ReadonlyMap<string, OptionTally>,
  quorum: number,
): string {
  if (confirmed) return `${weekdayName(confirmed.game_date)}'s locked in`;
  if (!leader) return "No one's in yet. Be the first.";
  const day = weekdayName(leader.game_date);
  const short = quorum - (tallies.get(leader.id)?.yes ?? 0);
  return short <= 0 ? `${day} has enough players` : `${day} leads, needs ${short} more`;
}
