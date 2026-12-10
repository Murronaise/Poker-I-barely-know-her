// Pure builder for the admin "Remind on WhatsApp" poll nudge.

export type ReminderOption = { id: string; game_date: string };
export type ReminderRsvp = { poll_option_id: string; user_id: string; response: string };

export type ReminderInput = {
  options: ReminderOption[];
  rsvps: ReminderRsvp[];
  /** user_id -> player name (registered players with an account). */
  users: Record<string, string>;
  /** Confirmed dates, YYYY-MM-DD. */
  confirmedDates: ReadonlySet<string>;
  /** Today, YYYY-MM-DD (dates before this are ignored). */
  todayIso: string;
  pollUrl: string;
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-01-08" -> "Fri 8 Jan" (timezone-safe). */
export function formatReminderDate(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAYS[dow]} ${d} ${MONTHS[m - 1]}`;
}

export function buildPollReminder(input: ReminderInput): string {
  const { options, rsvps, users, confirmedDates, todayIso, pollUrl } = input;
  const upcoming = options.filter((o) => o.game_date >= todayIso);
  const upcomingIds = new Set(upcoming.map((o) => o.id));

  const yesByOption = new Map<string, string[]>();
  const voted = new Set<string>();
  for (const r of rsvps) {
    if (!upcomingIds.has(r.poll_option_id)) continue;
    voted.add(r.user_id);
    if (r.response === "yes") {
      const list = yesByOption.get(r.poll_option_id) ?? [];
      list.push(r.user_id);
      yesByOption.set(r.poll_option_id, list);
    }
  }

  const top = upcoming
    .map((o) => ({ o, yes: yesByOption.get(o.id) ?? [] }))
    .filter((x) => x.yes.length > 0)
    .sort((a, b) => b.yes.length - a.yes.length || a.o.game_date.localeCompare(b.o.game_date))
    .slice(0, 3);

  const lines: string[] = ["🃏 Poker poll — get your votes in!", ""];

  if (top.length > 0) {
    lines.push("Top dates so far:");
    for (const { o, yes } of top) {
      let line = `• ${formatReminderDate(o.game_date)} — ${yes.length} yes`;
      if (yes.length <= 4) {
        const names = yes.map((id) => users[id]).filter(Boolean);
        if (names.length > 0) line += ` (${names.join(", ")})`;
      }
      if (confirmedDates.has(o.game_date)) line += " ✅ confirmed";
      lines.push(line);
    }
  } else {
    lines.push("No yes votes yet, be the first!");
  }

  const missing = Object.entries(users)
    .filter(([id]) => !voted.has(id))
    .map(([, name]) => name)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  if (missing.length > 0) {
    lines.push("", `Still to vote: ${missing.join(", ")}`);
  }

  lines.push("", `Tap your dates here 👉 ${pollUrl}`);
  return lines.join("\n");
}
