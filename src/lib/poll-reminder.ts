// Pure helpers for the admin poll "go vote" reminders (WhatsApp text + push).

export const VOTE_REMINDER_TITLE = "🃏 Poker night: get your votes in";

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
 * Caption that goes with the poster picture: two short lines (the poster
 * itself carries the threshold and dates). The link gets a per-minute `v` so
 * WhatsApp's link preview is fresh too.
 */
export function buildWhatsAppReminder(pollUrl: string, now: Date = new Date()): string {
  const link = `${pollUrl}${pollUrl.includes("?") ? "&" : "?"}v=${pollPreviewVersion(now)}`;
  return ["🃏 Get your votes in", `👉 ${link}`].join("\n");
}

export type VoteRow = { poll_option_id: string; user_id: string; response: string };

/**
 * Users who have a yes/maybe on one of `upcomingOptionIds`, or have said no to
 * every one of them, like the Monday reminder (reminder-recipients.ts).
 */
export function collectVoters(
  rsvps: readonly VoteRow[],
  upcomingOptionIds: ReadonlySet<string>,
): Set<string> {
  const voted = new Set<string>();
  const saidNo = new Map<string, Set<string>>();
  for (const r of rsvps) {
    if (!upcomingOptionIds.has(r.poll_option_id)) continue;
    if (r.response === "yes" || r.response === "maybe") voted.add(r.user_id);
    else if (r.response === "no") saidNo.set(r.user_id, (saidNo.get(r.user_id) ?? new Set()).add(r.poll_option_id));
  }
  saidNo.forEach((nights, user) => {
    if (nights.size === upcomingOptionIds.size) voted.add(user);
  });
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
