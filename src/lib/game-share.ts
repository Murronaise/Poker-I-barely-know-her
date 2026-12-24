// Helpers for sharing a finished game's results poster to WhatsApp.

import { siteAddress } from "./groups/ask-site";

/** The game page opened straight on its Payments tab. */
export function gamePaymentsPath(gameId: string): string {
  return `/games/history/${encodeURIComponent(gameId)}?tab=payments`;
}

/** Two-line caption that goes under the results poster. */
export function buildResultsCaption(origin: string, gameId: string): string {
  const base = origin.replace(/\/+$/, "");
  return ["🏆 Results are in. Losers, settle up", `👉 ${base}${siteAddress(gamePaymentsPath(gameId))}`].join("\n");
}

/** Sign-in link that comes back to the game's Payments tab. */
export function gamePaymentsLoginHref(gameId: string): string {
  return `/login?next=${encodeURIComponent(siteAddress(gamePaymentsPath(gameId)))}`;
}
