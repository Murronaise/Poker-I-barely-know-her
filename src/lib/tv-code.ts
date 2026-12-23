// The five cards a TV deals so a host can connect it. Always spades, and never
// two of the same, so there are 154,440 hands. Used on the phone and the server.

/** Every card there is, lowest first. T is the ten, so a hand is always five letters. */
export const TV_RANKS = "23456789TJQKA";

/** How a card's printed: "T" is "10". */
export const drawnRank = (rank: string): string => (rank === "T" ? "10" : rank);

/** "K742A", or null if it isn't five different cards. Small letters will do. */
export function parseTvCode(value: unknown): string | null {
  if (typeof value !== "string" || value.length !== 5) return null;
  const code = value.toUpperCase();
  const cards = new Set(code);
  return cards.size === 5 && [...cards].every((c) => TV_RANKS.includes(c)) ? code : null;
}
