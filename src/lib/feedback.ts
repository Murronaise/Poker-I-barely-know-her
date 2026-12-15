// "Send feedback" (FB1): the rules shared by the sheet, the API routes and the
// admin inbox. Pure and import-safe from both client and server code.
//
// Schema: supabase/migrations/20261215_feedback.sql. Feedback is named (each
// row carries the sender's account and player name); status is a small
// three-step flag the host moves by hand: new -> seen -> done.

export const FEEDBACK_CATEGORIES = ["bug", "idea", "other"] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_STATUSES = ["new", "seen", "done"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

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
  done: "Done",
};

export type FeedbackRow = {
  id: string;
  playerName: string;
  message: string;
  category: FeedbackCategory | null;
  status: FeedbackStatus;
  createdAt: string;
};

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

/** Reads a status-change body from the inbox. */
export function validateStatusChange(body: unknown): { id: string; status: FeedbackStatus } | null {
  if (!body || typeof body !== "object") return null;
  const { id, status } = body as Record<string, unknown>;
  if (typeof id !== "string" || id.length < 10 || id.length > 64) return null;
  if (!isFeedbackStatus(status)) return null;
  return { id, status };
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
