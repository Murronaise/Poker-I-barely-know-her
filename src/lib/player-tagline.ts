// Player taglines: one short line of banter a player (or the host) can set
// under their name. Stored in `players.tagline` (see
// supabase/migrations/20261215_player_tagline.sql, NOT YET APPLIED until
// Toby says so). Until that migration is applied, nothing here is shown or
// editable: the shared-data read reports `taglinesAvailable: false`.
//
// Pure helpers only (no server or browser imports), so both the API route and
// the pages can use them, and they can be unit-tested.

export const TAGLINE_MAX = 40;

export type TaglineCheck = { ok: true; value: string | null } | { ok: false; error: string };

/**
 * Tidies and checks a tagline from a request or a form.
 * - Whitespace (including line breaks) collapses to single spaces, then trims.
 * - Empty means "no tagline": returns `value: null`, which clears it.
 * - Longer than TAGLINE_MAX characters (counted as the database counts them,
 *   so an emoji is one character) is an error, never silently cut.
 */
export function checkTagline(raw: unknown): TaglineCheck {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "A tagline must be plain text." };
  const value = raw.replace(/\s+/g, " ").trim();
  if (value.length === 0) return { ok: true, value: null };
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    return { ok: false, error: "A tagline must be plain text." };
  }
  if ([...value].length > TAGLINE_MAX) {
    return { ok: false, error: `Keep it to ${TAGLINE_MAX} characters or fewer.` };
  }
  return { ok: true, value };
}

/** players.name -> tagline, only for players who have one. */
export function taglineMapFromRows(
  rows: { name: string; tagline: string | null }[],
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const row of rows) {
    const text = typeof row.tagline === "string" ? row.tagline.trim() : "";
    if (text) map[row.name] = text;
  }
  return map;
}
