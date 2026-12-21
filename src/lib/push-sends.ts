// Server-only helpers shared by the push-notification routes:
//
//   * push_sends idempotency ledger (claim before send, release on failure)
//   * player name → users.user_id resolution (case-insensitive + aliases)
//   * "who can we reach?" (phone-app tokens + website subscriptions)
//   * small formatters for notification copy
//
// Pass a service-role client (createSupabaseServiceClient): push_sends,
// push_tokens and web_push_subscriptions are not writable/readable by
// regular users. Never import this from a client component.
//
// Schema: supabase/migrations/create_push_sends.sql.

import type { SupabaseClient } from "@supabase/supabase-js";
import { formatMoneyPence } from "./money";

const TABLE = "push_sends";

export type PushSendKind =
  | "game-settled"
  | "achievement-unlocked"
  | "personal-best"
  | "game-confirmed"
  | "game-cancelled"
  | "client-error"
  | "settlement-reminder"
  | "game-day"
  | "vote-reminder"
  | "weekend-reminder"
  | "payment-reminder"
  | "whatsapp-reminder-nudge"
  | "player-claim-alert"
  | "quarterly-wrap";

export type ClaimResult =
  | { status: "claimed" }
  | { status: "duplicate" }
  | { status: "error"; error: string };

type DbError = { code?: string; message: string };

function describeDbError(error: DbError): string {
  // 42P01 = undefined_table (Postgres); PGRST205 = table not in PostgREST's
  // schema cache. Either way the migration hasn't been applied yet.
  if (error.code === "42P01" || error.code === "PGRST205") {
    return "push_sends table is missing; apply supabase/migrations/create_push_sends.sql";
  }
  return error.message;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Record that (kind, ref) is being sent. Exactly one concurrent caller gets
 * "claimed"; everyone else gets "duplicate". Claim BEFORE sending so a
 * double-click or a cron re-run can't double-notify.
 */
export async function claimPushSend(
  sb: SupabaseClient,
  kind: PushSendKind,
  ref: string,
): Promise<ClaimResult> {
  try {
    const { error } = await sb.from(TABLE).insert({ kind, ref });
    if (!error) return { status: "claimed" };
    // 23505 = unique_violation → already sent.
    if (error.code === "23505") return { status: "duplicate" };
    return { status: "error", error: describeDbError(error) };
  } catch (err) {
    return { status: "error", error: errorMessage(err) };
  }
}

/**
 * Undo a claim, so a later attempt can retry. Used when nothing at all could
 * be delivered. Best effort: returns an error string instead of throwing.
 */
export async function releasePushSend(
  sb: SupabaseClient,
  kind: PushSendKind,
  ref: string,
): Promise<string | null> {
  try {
    const { error } = await sb.from(TABLE).delete().eq("kind", kind).eq("ref", ref);
    return error ? describeDbError(error) : null;
  } catch (err) {
    return errorMessage(err);
  }
}

/** Which of `refs` (or every ref, when omitted) already have a row for `kind`. */
export async function fetchPushSendRefs(
  sb: SupabaseClient,
  kind: PushSendKind,
  refs?: readonly string[],
): Promise<{ refs: Set<string>; error: string | null }> {
  if (refs && refs.length === 0) return { refs: new Set(), error: null };
  try {
    let query = sb.from(TABLE).select("ref").eq("kind", kind);
    if (refs) query = query.in("ref", Array.from(new Set(refs)));
    const { data, error } = await query;
    if (error) return { refs: new Set(), error: describeDbError(error) };
    return {
      refs: new Set(((data ?? []) as { ref: string }[]).map((r) => r.ref)),
      error: null,
    };
  } catch (err) {
    return { refs: new Set(), error: errorMessage(err) };
  }
}

// ---- Recipients -------------------------------------------------------------

/**
 * Map each player name (as written in a game's roster) to the user ids of
 * the accounts it belongs to. Matching is case-insensitive on
 * users.player_name, and both sides are first run through player_aliases
 * (alias_lower → canonical_name), so "tobby" in an old game still reaches the
 * "Toby" account. A name with no account maps to [].
 *
 * Keys of the returned map are the lower-cased input names.
 * Throws if the users table can't be read; a missing aliases table is
 * tolerated (no aliases).
 */
export async function resolvePlayerUserIds(
  sb: SupabaseClient,
  names: readonly string[],
): Promise<Map<string, string[]>> {
  const [usersRes, aliasesRes] = await Promise.all([
    sb.from("user_directory").select("user_id, player_name"),
    sb.from("player_aliases").select("alias_lower, canonical_name"),
  ]);
  if (usersRes.error) {
    throw new Error(`users fetch: ${usersRes.error.message}`);
  }

  const aliases = new Map<string, string>();
  if (!aliasesRes.error) {
    ((aliasesRes.data ?? []) as { alias_lower: string; canonical_name: string }[]).forEach(
      (a) => aliases.set(a.alias_lower.trim().toLowerCase(), a.canonical_name),
    );
  }
  const canonicalKey = (name: string): string => {
    const trimmed = name.trim();
    return (aliases.get(trimmed.toLowerCase()) ?? trimmed).toLowerCase();
  };

  const idsByKey = new Map<string, string[]>();
  ((usersRes.data ?? []) as { user_id: string; player_name: string | null }[]).forEach((u) => {
    if (!u.player_name) return;
    const key = canonicalKey(u.player_name);
    const list = idsByKey.get(key) ?? [];
    if (!list.includes(u.user_id)) list.push(u.user_id);
    idsByKey.set(key, list);
  });

  const out = new Map<string, string[]>();
  names.forEach((name) => {
    out.set(name.toLowerCase(), idsByKey.get(canonicalKey(name)) ?? []);
  });
  return out;
}

/** Every user with at least one phone-app token or website push subscription. */
export async function reachablePushUserIds(sb: SupabaseClient): Promise<string[]> {
  const [tokensRes, webRes] = await Promise.all([
    sb.from("push_tokens").select("user_id"),
    sb.from("web_push_subscriptions").select("user_id"),
  ]);
  if (tokensRes.error) {
    throw new Error(`push tokens fetch: ${tokensRes.error.message}`);
  }
  if (webRes.error) {
    throw new Error(`web push subscriptions fetch: ${webRes.error.message}`);
  }
  return Array.from(
    new Set(
      [
        ...((tokensRes.data ?? []) as { user_id: string }[]),
        ...((webRes.data ?? []) as { user_id: string }[]),
      ].map((r) => r.user_id),
    ),
  );
}

// ---- Formatting -------------------------------------------------------------

/** 1250 → "£12.50", 1200 → "£12". Always unsigned. */
export function formatPounds(pence: number): string {
  const abs = Math.abs(Math.round(pence));
  return formatMoneyPence(abs);
}

/** 1250 → "+£12.50", -800 → "−£8", 0 → "£0". */
export function formatSignedPounds(pence: number): string {
  const rounded = Math.round(pence);
  return formatMoneyPence(rounded, { signed: true });
}

/**
 * Timestamp (local midnight) for a game's human date label ("1 May 2026",
 * "May 1, 2026"), falling back to a YYYY-MM-DD game id. null if neither parses.
 */
export function parseGameDate(label: string, gameId?: string): number | null {
  const fromLabel = Date.parse(label);
  if (Number.isFinite(fromLabel)) return fromLabel;
  const isoMatch = gameId?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const ts = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
    ).getTime();
    if (Number.isFinite(ts)) return ts;
  }
  return null;
}

/**
 * "Sat 1 Nov" (plus the year when it isn't this year) for a game's date
 * label, or the raw label when it can't be parsed.
 */
export function formatGameDateShort(
  label: string,
  gameId?: string,
  now: Date = new Date(),
): string {
  const ts = parseGameDate(label, gameId);
  if (ts === null) return label;
  const d = new Date(ts);
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** "2026-12-05" → "Sat 5 Dec". TZ-independent. */
export function formatIsoDateShort(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "19:30:00" → "7:30pm", "19:00:00" → "7pm". Returns "" for junk input. */
export function formatStartTime(time: string | null | undefined): string {
  if (!time) return "";
  const [hhRaw, mmRaw] = time.split(":");
  const hh = parseInt(hhRaw, 10);
  const mm = parseInt(mmRaw ?? "0", 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "";
  const suffix = hh >= 12 ? "pm" : "am";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm === 0 ? `${h12}${suffix}` : `${h12}:${String(mm).padStart(2, "0")}${suffix}`;
}

/** Today's calendar date in the UK, as YYYY-MM-DD. */
export function todayIsoLondon(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** ISO-8601 week key, e.g. "2026-W49". Weeks start on Monday (UTC). */
export function isoWeekKey(now: Date = new Date()): string {
  const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = t.getUTCDay() || 7; // Sunday → 7
  t.setUTCDate(t.getUTCDate() + 4 - day); // the Thursday of this ISO week
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((t.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
