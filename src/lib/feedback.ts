// "Send feedback" (FB1): the rules shared by the sheet, the API routes and the
// admin inbox. Pure and import-safe from both client and server code.
//
// Schema: supabase/migrations/20261215_feedback.sql (+ 20261216_feedback_coming_up.sql).
// Feedback is named (each row carries the sender's account and player name);
// status is a flag the host moves by hand: new -> seen -> planned -> in_progress
// -> done. "planned" and "in_progress" items can carry a short host-written
// public note, which is all players ever see of them (CH1, "Coming up").

export const FEEDBACK_CATEGORIES = ["bug", "idea", "other"] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_STATUSES = ["new", "seen", "planned", "in_progress", "done"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** The two statuses that can appear on the public "Coming up" list. */
export const PUBLIC_STATUSES = ["in_progress", "planned"] as const;
export type PublicStatus = (typeof PUBLIC_STATUSES)[number];

export function isPublicStatus(status: FeedbackStatus): status is PublicStatus {
  return (PUBLIC_STATUSES as readonly string[]).includes(status);
}

/** Longest public note the host can write (matches the database check). */
export const PUBLIC_NOTE_MAX_LENGTH = 200;

export const FEEDBACK_MAX_LENGTH = 2000;
/** Most messages one player can send in an hour (stops a stuck button or a prank flooding the inbox). */
export const FEEDBACK_HOURLY_LIMIT = 5;

export const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: "Bug",
  idea: "Idea",
  other: "Other",
};

export const STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: "New",
  seen: "Seen",
  planned: "Planned",
  in_progress: "In progress",
  done: "Done",
};

export type FeedbackRow = {
  id: string;
  playerName: string;
  message: string;
  category: FeedbackCategory | null;
  status: FeedbackStatus;
  /** Host-written blurb shown to players while planned / in progress. */
  publicNote: string | null;
  createdAt: string;
};

/** One line of the public "Coming up" list: the host's words and nothing else. */
export type ComingUpItem = { status: PublicStatus; note: string };

export type NewFeedback = { message: string; category: FeedbackCategory | null };

export function isFeedbackCategory(value: unknown): value is FeedbackCategory {
  return typeof value === "string" && (FEEDBACK_CATEGORIES as readonly string[]).includes(value);
}

export function isFeedbackStatus(value: unknown): value is FeedbackStatus {
  return typeof value === "string" && (FEEDBACK_STATUSES as readonly string[]).includes(value);
}

/** Reads a submission body; null for anything that isn't a usable message. */
export function validateFeedback(body: unknown): NewFeedback | null {
  if (!body || typeof body !== "object") return null;
  const { message, category } = body as Record<string, unknown>;
  if (typeof message !== "string") return null;
  const trimmed = message.trim();
  if (trimmed.length === 0 || trimmed.length > FEEDBACK_MAX_LENGTH) return null;
  if (category !== undefined && category !== null && !isFeedbackCategory(category)) return null;
  return { message: trimmed, category: category ?? null };
}

export type FeedbackUpdate = { id: string; status?: FeedbackStatus; publicNote?: string | null };

/**
 * Reads an inbox change: a new status, a new public note, or both. A note is
 * trimmed, and an empty one means "clear it" (null). Anything else is rejected.
 */
export function validateFeedbackUpdate(body: unknown): FeedbackUpdate | null {
  if (!body || typeof body !== "object") return null;
  const { id, status, publicNote } = body as Record<string, unknown>;
  if (typeof id !== "string" || id.length < 10 || id.length > 64) return null;
  const update: FeedbackUpdate = { id };
  if (status !== undefined) {
    if (!isFeedbackStatus(status)) return null;
    update.status = status;
  }
  if (publicNote !== undefined) {
    if (publicNote !== null && typeof publicNote !== "string") return null;
    const trimmed = (publicNote ?? "").trim();
    if (trimmed.length > PUBLIC_NOTE_MAX_LENGTH) return null;
    update.publicNote = trimmed === "" ? null : trimmed;
  }
  if (update.status === undefined && update.publicNote === undefined) return null;
  return update;
}

/** Reads the rows `coming_up()` returns, dropping anything malformed; in-progress first. */
export function parseComingUp(data: unknown): ComingUpItem[] {
  if (!Array.isArray(data)) return [];
  const items: ComingUpItem[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const { status, public_note } = row as Record<string, unknown>;
    if (status !== "planned" && status !== "in_progress") continue;
    if (typeof public_note !== "string" || public_note.trim() === "") continue;
    items.push({ status, note: public_note.trim() });
  }
  // Stable sort: in progress before planned, otherwise the order the database gave.
  return items.sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress"));
}

/** Notification copy for the admins' phones: who sent it, and the start of what they said. */
export function feedbackPushCopy(
  playerName: string,
  message: string,
  category: FeedbackCategory | null,
): { title: string; body: string } {
  const collapsed = message.replace(/\s+/g, " ").trim();
  const preview = collapsed.length > 110 ? `${collapsed.slice(0, 109).trimEnd()}…` : collapsed;
  const kind = category ? ` (${CATEGORY_LABELS[category].toLowerCase()})` : "";
  return { title: `New feedback from ${playerName}${kind}`, body: preview };
}

/** True when the database error means the feedback table hasn't been created yet. */
export function isMissingFeedbackTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  // 42P01 = undefined_table; PGRST205 = not in PostgREST's schema cache.
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /relation .*feedback.* does not exist|could not find the table .*feedback/i.test(error.message ?? "")
  );
}
