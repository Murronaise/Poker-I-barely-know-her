// Player-name locking (review item A2, decision I5, Toby's "lock only taken
// names" choice).
//
// History, "you owe" alerts and "I've paid" claims follow an account's
// player name, so once an account has a name only the admin can change it.
// The database enforces this (supabase/migrations/20261211_lock_player_names.sql);
// these helpers keep the app's wording and fallback in step with it.
// Pure: no Supabase calls.

/** Shown on the Account page under the (read-only) player name. */
export const RENAME_HINT = "Ask Toby to rename";

/**
 * The name given to an account with no usable name, mirroring the SQL
 * signup trigger: "Player-" plus the first 8 hex digits of the user id.
 * Not derived from the email, whose first part (e.g. "john.smith") often
 * breaks the player-name rule and would make the insert fail.
 */
export function fallbackPlayerName(userId: string): string {
  const hex = userId.replace(/-/g, "").slice(0, 8);
  return `Player-${hex || "new"}`;
}
