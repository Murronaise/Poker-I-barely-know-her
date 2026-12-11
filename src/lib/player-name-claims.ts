// Player-name claiming rules (review item A2, decision I5).
//
// History, "you owe" alerts and "I've paid" claims follow an account's
// player name, so names are locked: only the admin renames, and a new
// signup can't take a name that's already on the roster. The database
// enforces both (supabase/migrations/20261211_lock_player_names.sql); these
// helpers let the signup and account pages explain it before the database
// says no. Pure: no Supabase calls.

/** Shown on the Account page under the (read-only) player name. */
export const RENAME_HINT = "Ask Toby to rename";

/** Signup message when the chosen name is already a roster player's. */
export function rosterNameMessage(name: string): string {
  return `"${name.trim()}" is already a player here. If that's you, sign up with another name (e.g. ${suggestAltName(name)}) and ask Toby to switch your account to it.`;
}

/** Case- and space-insensitive key, matching lower(btrim(name)) in SQL. */
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Every name that already belongs to someone on the roster: roster rows,
 * names in any saved game, and admin aliases (both sides). Returned as
 * keys (see `nameKey`). Blank entries are ignored.
 */
export function buildRosterNameSet(sources: {
  playerNames?: Iterable<string | null | undefined>;
  gamePlayerNames?: Iterable<string | null | undefined>;
  aliases?: Iterable<{ alias_lower?: string | null; canonical_name?: string | null }>;
}): Set<string> {
  const out = new Set<string>();
  const add = (n: string | null | undefined) => {
    if (typeof n !== "string") return;
    const k = nameKey(n);
    if (k) out.add(k);
  };
  for (const n of sources.playerNames ?? []) add(n);
  for (const n of sources.gamePlayerNames ?? []) add(n);
  for (const a of sources.aliases ?? []) {
    add(a.alias_lower);
    add(a.canonical_name);
  }
  return out;
}

/** True when a signup with this name would take a roster player's name. */
export function isRosterName(name: string, roster: ReadonlySet<string>): boolean {
  const k = nameKey(name);
  return k.length > 0 && roster.has(k);
}

/**
 * The name given to an account with no usable name, mirroring the SQL
 * signup trigger: "Player-" plus the first 8 hex digits of the user id.
 * Never derived from the email, which could be a roster name.
 */
export function fallbackPlayerName(userId: string): string {
  const hex = userId.replace(/-/g, "").slice(0, 8);
  return `Player-${hex || "new"}`;
}

/** A gentle alternative for the signup hint: "Kai" -> "Kai B". */
function suggestAltName(name: string): string {
  const base = name.trim().replace(/\s+/g, " ");
  return base.length <= 22 ? `${base} B` : `${base.slice(0, 22)} B`;
}

/**
 * Supabase reports a refused signup (our trigger raising) only as
 * "Database error saving new user". Recognise it so the page can show a
 * useful message instead.
 */
export function isSignupDbRefusal(message: string | null | undefined): boolean {
  return /database error saving new user/i.test(message ?? "");
}
