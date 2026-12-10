// Pure helpers for the admin poll "go vote" reminders (WhatsApp text + push).

export const VOTE_REMINDER_TITLE = "🃏 Poker night — get your votes in";

/** Push notifications can't render bold/italic, so this is plain text. */
export function voteReminderPushBody(minPlayers: number): string {
  return `Tap the dates you can make. ${minPlayers}+ votes = game on.`;
}

/**
 * Cache-buster for the poll link, e.g. "20261210-1432" (UTC, to the minute).
 * WhatsApp caches link previews per URL, so each reminder gets its own `v`
 * and therefore a fresh preview with the current vote counts.
 */
export function pollPreviewVersion(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}` +
    `-${p(now.getUTCHours())}${p(now.getUTCMinutes())}`
  );
}

/**
 * Default WhatsApp message: a general nudge, no dates or names. Short lines
 * (WhatsApp *bold* / _italic_) so nothing wraps on a phone; only the link
 * line is longer.
 */
export function buildWhatsAppReminder(
  pollUrl: string,
  minPlayers: number,
  now: Date = new Date(),
): string {
  const link = `${pollUrl}${pollUrl.includes("?") ? "&" : "?"}v=${pollPreviewVersion(now)}`;
  return [
    "*🃏 POKER NIGHT*",
    "_Get your votes in!_",
    "",
    "📅 Tap the dates you can make",
    `✅ ${minPlayers}+ votes = game on`,
    "",
    `👉 ${link}`,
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
