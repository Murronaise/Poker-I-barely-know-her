// Shared types + helpers for the poll system. Pure data/logic — no React,
// no Supabase imports here so it can be used from server and client alike.

export type PollStatus = "open" | "confirmed" | "cancelled" | "superseded";
export type RsvpResponse = "yes" | "maybe" | "no";

export type PollOption = {
  id: string;
  poll_id: string;
  game_date: string;       // YYYY-MM-DD
  start_time: string;      // HH:MM:SS
  label: string;
  is_bank_holiday: boolean;
};

export type Rsvp = {
  id: string;
  poll_id: string;
  poll_option_id: string;
  user_id: string;
  response: RsvpResponse;
  created_at: string;
  updated_at: string;
};

export type Poll = {
  id: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  weekend_start_date: string; // YYYY-MM-DD (the Friday)
  status: PollStatus;
  confirmed_option_id: string | null;
  min_players: number;
  parent_poll_id: string | null;
  notes: string | null;
};

export type PollWithDetails = Poll & {
  options: PollOption[];
  rsvps: Rsvp[];
};

/** Per-option tallies used in the UI. */
export type OptionTally = {
  optionId: string;
  yes: number;
  maybe: number;
  no: number;
  voters: { yes: string[]; maybe: string[]; no: string[] }; // user_ids
};

export function tallyPoll(poll: PollWithDetails): Map<string, OptionTally> {
  const out = new Map<string, OptionTally>();
  for (const opt of poll.options) {
    out.set(opt.id, {
      optionId: opt.id,
      yes: 0, maybe: 0, no: 0,
      voters: { yes: [], maybe: [], no: [] },
    });
  }
  for (const r of poll.rsvps) {
    const t = out.get(r.poll_option_id);
    if (!t) continue;
    t[r.response]++;
    t.voters[r.response].push(r.user_id);
  }
  return out;
}

/** A signed-in user's optimistic vote that hasn't been confirmed by the database yet. */
export type PendingVote = {
  userId: string;
  /** The vote the user wants on this option, or null when they toggled it off. */
  rsvp: Rsvp | null;
};

/**
 * Re-apply optimistic votes on top of freshly fetched rsvps, so a refetch that
 * was answered before a write landed can't undo a newer vote. Keys of
 * `pending` are option ids. Other people's rsvps and untouched options pass
 * through unchanged.
 */
export function overlayPendingVotes(
  fetched: readonly Rsvp[],
  pending: ReadonlyMap<string, PendingVote>,
): Rsvp[] {
  if (pending.size === 0) return fetched.slice();
  const out = fetched.filter((r) => {
    const p = pending.get(r.poll_option_id);
    return !(p && p.userId === r.user_id);
  });
  for (const p of pending.values()) if (p.rsvp) out.push(p.rsvp);
  return out;
}

/** What a vote tap (or an Undo) should do: "tap" toggles/switches, "set" forces an exact vote (null = no vote). */
export type VoteIntent = { kind: "tap"; response: RsvpResponse } | { kind: "set"; response: RsvpResponse | null };

export type VotePlan = {
  action: "insert" | "update" | "delete" | "none";
  /** The existing row being changed or removed (not set for an insert). */
  rowId: string | null;
  /** The vote this user should have afterwards (null = none). */
  next: RsvpResponse | null;
  /** The vote they had before (null = none); this is what Undo restores. */
  previous: RsvpResponse | null;
};

/**
 * Decide what a vote change means, looking at the user's CURRENT vote on the option.
 * Always pass the live list of rsvps: planning against an old copy (e.g. the one captured
 * when the "Undo" toast appeared) makes an undo insert a duplicate row instead of removing one.
 */
export function planVoteChange(
  rsvps: readonly Rsvp[],
  userId: string,
  optionId: string,
  intent: VoteIntent,
): VotePlan {
  const existing = rsvps.find((r) => r.user_id === userId && r.poll_option_id === optionId) ?? null;
  const previous = existing?.response ?? null;
  const next = intent.kind === "tap" ? (previous === intent.response ? null : intent.response) : intent.response;
  if (next === previous) return { action: "none", rowId: existing?.id ?? null, next, previous };
  if (next === null) return { action: "delete", rowId: existing!.id, next, previous };
  if (existing) return { action: "update", rowId: existing.id, next, previous };
  return { action: "insert", rowId: null, next, previous };
}

/** Suggested winner = option with most yes votes; ties broken by maybe count. */
export function suggestWinner(poll: PollWithDetails): PollOption | null {
  if (poll.options.length === 0) return null;
  const tallies = tallyPoll(poll);
  return [...poll.options].sort((a, b) => {
    const ta = tallies.get(a.id)!;
    const tb = tallies.get(b.id)!;
    if (tb.yes !== ta.yes) return tb.yes - ta.yes;
    if (tb.maybe !== ta.maybe) return tb.maybe - ta.maybe;
    return a.game_date.localeCompare(b.game_date);
  })[0];
}

/**
 * Given any date, return the Friday of that calendar weekend (Fri-Sun).
 * If the input is already Fri/Sat/Sun, we walk back to the Friday.
 * If it's Mon-Thu, we walk forward to the upcoming Friday.
 */
export function fridayOf(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const dow = d.getDay(); // 0=Sun, 5=Fri, 6=Sat
  let delta = 0;
  if (dow === 0) delta = -2;        // Sun → back to Fri
  else if (dow === 6) delta = -1;   // Sat → back to Fri
  else if (dow === 5) delta = 0;    // Fri → today
  else delta = 5 - dow;             // Mon-Thu → forward to Fri
  d.setDate(d.getDate() + delta);
  return d;
}

/** Default minimum players for a viable game. */
export const DEFAULT_MIN_PLAYERS = 4;

// ---- "First / last weekend of the month" helpers ---------------------------
// Group rule: we only play the first or last weekend of any month — the
// Yearly Calendar uses these to find and highlight those weekends. A
// "weekend" is keyed off its Friday (matching `weekend_start_date`
// everywhere else).

/** Returns the date of the first Friday of `year`/`monthIdx` (0-based month). */
export function firstFridayOfMonth(year: number, monthIdx: number): Date {
  const d = new Date(year, monthIdx, 1);
  // 0=Sun, 5=Fri. (5 - dow + 7) % 7 = days to next Friday (0 if already Fri).
  const offset = (5 - d.getDay() + 7) % 7;
  d.setDate(1 + offset);
  return d;
}

/** Returns the date of the last Friday of `year`/`monthIdx` (0-based month). */
export function lastFridayOfMonth(year: number, monthIdx: number): Date {
  // Step back from the last day of the month to the most recent Friday.
  const lastDay = new Date(year, monthIdx + 1, 0);
  const offset = (lastDay.getDay() - 5 + 7) % 7;
  lastDay.setDate(lastDay.getDate() - offset);
  return lastDay;
}

export type WeekendSlot = {
  /** The Friday of this weekend. */
  friday: Date;
  /** "first" or "last" within its month. */
  position: "first" | "last";
  /** e.g. "March 2026" — the month the Friday falls in. */
  monthLabel: string;
};

/**
 * Generate the next `count` first/last weekends starting from `from`. The list
 * is sorted by date and de-duplicated (some months a single Friday is BOTH
 * the first and last; we keep one entry).
 */
export function upcomingFirstAndLastWeekends(
  from: Date = new Date(),
  count = 6,
): WeekendSlot[] {
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);

  const slots: WeekendSlot[] = [];
  // Walk month by month — the loop bound is generous so we always fill `count`.
  for (let i = 0; slots.length < count && i < count + 4; i++) {
    const probe = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const year = probe.getFullYear();
    const monthIdx = probe.getMonth();
    const monthLabel = probe.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

    const first = firstFridayOfMonth(year, monthIdx);
    const last = lastFridayOfMonth(year, monthIdx);

    if (first >= start) {
      slots.push({ friday: first, position: "first", monthLabel });
    }
    // Skip duplicate when the month only contains one Friday slot.
    if (last >= start && last.getTime() !== first.getTime()) {
      slots.push({ friday: last, position: "last", monthLabel });
    }
  }

  return slots
    .sort((a, b) => a.friday.getTime() - b.friday.getTime())
    .slice(0, count);
}

/**
 * Returns the next "monthly boundary pair" strictly after `after`. A pair is
 * the (last weekend of monthN, first weekend of monthN+1) tuple — both keyed
 * by their Friday. The Yearly Calendar's summary banner uses this (via
 * `currentOrNextBoundaryPair` below) to find the leading vote count across
 * the two nearest playable weekends, since the group plays only the first or
 * last weekend of a month.
 *
 * A pair qualifies when its earliest Friday (the "last of monthN") is
 * strictly after `after` — i.e. there's no point highlighting a weekend
 * whose earliest playable date has already passed.
 */
export function nextMonthlyBoundaryPair(after: Date): {
  lastFriday: Date;
  firstFridayNext: Date;
} {
  const cursor = new Date(after);
  cursor.setHours(0, 0, 0, 0);
  // We probe at most ~24 months out; in practice the loop returns on the
  // first or second iteration but we bound it so a bad input can't spin.
  for (let i = 0; i < 24; i++) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const lastFriday = lastFridayOfMonth(year, month);
    if (lastFriday > after) {
      // First Friday of the following month.
      const nextMonth = new Date(year, month + 1, 1);
      const firstFridayNext = firstFridayOfMonth(
        nextMonth.getFullYear(),
        nextMonth.getMonth(),
      );
      return { lastFriday, firstFridayNext };
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }
  // Unreachable in practice — the loop covers 2 years from any starting
  // date. If it ever falls through, return something rather than throw so
  // the caller's error path is just "duplicate poll", not 500.
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const lastFriday = lastFridayOfMonth(year, month);
  const nextMonth = new Date(year, month + 1, 1);
  const firstFridayNext = firstFridayOfMonth(
    nextMonth.getFullYear(),
    nextMonth.getMonth(),
  );
  return { lastFriday, firstFridayNext };
}

/**
 * The boundary pair to highlight for "today". `nextMonthlyBoundaryPair` needs
 * the last Friday to be strictly after its input, so passing today on the last
 * Friday/Saturday/Sunday of a month skipped the weekend being played right now.
 * Anchor on the day before this weekend's Friday instead (Mon-Thu already
 * resolve to the upcoming Friday, so those days are unchanged).
 */
export function currentOrNextBoundaryPair(today: Date): {
  lastFriday: Date;
  firstFridayNext: Date;
} {
  const after = fridayOf(today);
  after.setDate(after.getDate() - 1);
  return nextMonthlyBoundaryPair(after);
}
