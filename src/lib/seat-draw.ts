// Random seat draw for the live game. The host draws once at the start (or
// whenever the table reshuffles); the result lives in the live-game snapshot
// (`LiveGameSnapshot.seating`) so it survives a reload and reaches the
// spectator view through the cloud autosave.


import { bankerHere } from "@/lib/groups/settings";

export type SeatDraw = {
  /** Epoch ms of the draw. Spectators replay the reveal when this changes. */
  drawnAt: number;
  /** Player names in seat order: index 0 is seat 1, going clockwise. */
  seats: string[];
  /** Index into `seats` of the first dealer (the button). */
  dealerSeat: number;
};

/** Unbiased random int in [0, n). Uses crypto where available. */
function randomInt(n: number): number {
  if (n <= 1) return 0;
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (c?.getRandomValues) {
    // Rejection sampling so every index is equally likely.
    const limit = Math.floor(0x1_0000_0000 / n) * n;
    const buf = new Uint32Array(1);
    for (;;) {
      c.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % n;
    }
  }
  return Math.floor(Math.random() * n);
}

/**
 * Shuffle `names` into seats and pick a dealer. If `bankerHere` (Toby) is
 * one of the names, he always runs the game in real life, so he's pinned to
 * seat 1 (index 0) and dealt the first button (`dealerSeat: 0`) — everyone
 * else is still shuffled uniformly at random into the remaining seats. When
 * he's not playing (a test game, or a session someone else runs), seats and
 * dealer are both uniformly random, same as before.
 */
export function drawSeats(names: string[], now: number = Date.now()): SeatDraw {
  const adminIdx = names.indexOf(bankerHere());
  if (adminIdx === -1) {
    const seats = [...names];
    for (let i = seats.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [seats[i], seats[j]] = [seats[j], seats[i]];
    }
    return { drawnAt: now, seats, dealerSeat: randomInt(seats.length) };
  }

  const rest = names.filter((_, i) => i !== adminIdx);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return { drawnAt: now, seats: [bankerHere(), ...rest], dealerSeat: 0 };
}

/**
 * Dealing order: the dealer first, then clockwise round the table. The deal
 * passes to the next name in this list each hand.
 */
export function dealerOrder(draw: SeatDraw): string[] {
  const n = draw.seats.length;
  if (n === 0) return [];
  const start = ((draw.dealerSeat % n) + n) % n;
  return draw.seats.map((_, i) => draw.seats[(start + i) % n]);
}

/** Validates a seat draw read back from storage; null if it's malformed. */
export function parseSeatDraw(value: unknown): SeatDraw | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<SeatDraw>;
  if (
    typeof v.drawnAt !== "number" ||
    !Number.isFinite(v.drawnAt) ||
    !Array.isArray(v.seats) ||
    !v.seats.every((s) => typeof s === "string") ||
    typeof v.dealerSeat !== "number" ||
    !Number.isInteger(v.dealerSeat) ||
    v.dealerSeat < 0 ||
    v.dealerSeat >= v.seats.length
  ) {
    return null;
  }
  return { drawnAt: v.drawnAt, seats: [...v.seats], dealerSeat: v.dealerSeat };
}
