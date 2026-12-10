// Pure helpers for the admin poll "go vote" reminders (WhatsApp text + push).

export const VOTE_REMINDER_TITLE = "Poker night — get your votes in 🃏";

export function voteReminderPushBody(minPlayers: number): string {
  return `Pick the dates you can make. Any date with ${minPlayers}+ votes becomes a game.`;
}

/** Default WhatsApp message: a general nudge, no dates or names. */
export function buildWhatsAppReminder(pollUrl: string, minPlayers: number): string {
  return [
    "🃏 Poker night reminder — get your votes in for the next game!",
    "Pick every date you can make. " +
      `Any date with ${minPlayers}+ votes becomes a game.`,
    `👉 ${pollUrl}`,
  ].join("\n");
}

export type VoteRow = { poll_option_id: string; user_id: string; response: string };

/** Users who have a yes/maybe on one of `upcomingOptionIds`. */
export function collectVoters(
  rsvps: readonly VoteRow[],
  upcomingOptionIds: ReadonlySet<string>,
): Set<string> {
  const voted = new Set<string>();
  for (const r of rsvps) {
    if (!upcomingOptionIds.has(r.poll_option_id)) continue;
    if (r.response === "yes" || r.response === "maybe") voted.add(r.user_id);
  }
  return voted;
}

/** Reachable users who haven't voted, plus how many were skipped for having voted. */
export function splitByVoted(
  reachable: readonly string[],
  voted: ReadonlySet<string>,
): { recipients: string[]; skippedVoted: number } {
  const unique = Array.from(new Set(reachable));
  const recipients = unique.filter((id) => !voted.has(id));
  return { recipients, skippedVoted: unique.length - recipients.length };
}
