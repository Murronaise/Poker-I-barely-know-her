// The sums behind the live table's small tools: the shot clock, the food bill,
// bomb pots and sharing out a miscount. Pure, and in whole pence or milliseconds.

/** Share pence out by weight, to the penny. The odd pennies go to the biggest leftovers, then in order. */
export function shareOut(pence: number, weights: readonly number[]): number[] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (pence * w) / total);
  const shares = exact.map(Math.floor);
  let odd = pence - shares.reduce((sum, s) => sum + s, 0);
  const order = exact.map((e, i) => ({ i, left: e - shares[i] })).filter(({ i }) => weights[i] > 0).sort((a, b) => b.left - a.left || a.i - b.i);
  for (const { i } of order) {
    if (odd <= 0) break;
    shares[i] += 1;
    odd -= 1;
  }
  return shares;
}

/** One bill between everybody who ate. */
export const splitBill = (pence: number, eaters: number) => shareOut(pence, Array<number>(eaters).fill(1));

/**
 * A miscount shared by who won most: whoever counted the biggest win is likeliest
 * to have counted wrong. Too much counted comes off the winners, never below what
 * they bought in for. Null when nobody's up, so there's nothing to go by.
 */
export function rescaleByWinningsPence(
  buyInPence: readonly number[],
  cashOutPence: readonly number[],
): { amountsPence: number[]; diffCents: number } | null {
  const nets = cashOutPence.map((c, i) => c - buyInPence[i]);
  const diffCents = nets.reduce((sum, n) => sum + n, 0);
  const wins = nets.map((n) => Math.max(0, n));
  if (!wins.some((w) => w > 0)) return null;
  const shares = shareOut(Math.abs(diffCents), wins);
  return { amountsPence: cashOutPence.map((c, i) => (diffCents > 0 ? c - shares[i] : c + shares[i])), diffCents };
}

/** Running until `endsAt`, or stopped with `leftMs` to go. */
export type ShotClock = { endsAt: number } | { leftMs: number };

export const shotLeft = (clock: ShotClock, now: number) =>
  "endsAt" in clock ? Math.max(0, clock.endsAt - now) : clock.leftMs;

export const pauseShot = (clock: ShotClock, now: number): ShotClock => ({ leftMs: shotLeft(clock, now) });
export const runShot = (clock: ShotClock, now: number): ShotClock => ({ endsAt: now + shotLeft(clock, now) });

/** More time to think. It carries on running, or stays stopped, as it was. Out of time means starting again. */
export function addShotTime(clock: ShotClock, extraMs: number, now: number): ShotClock {
  const left = shotLeft(clock, now) + extraMs;
  return "endsAt" in clock ? { endsAt: now + left } : { leftMs: left };
}

/** A bomb pot every so many minutes, the next one at `dueAt`. */
export type BombPots = { everyMin: number; dueAt: number };
export const BOMB_MINUTES = [30, 45, 60, 90];

export const startBombPots = (everyMin: number, now: number): BombPots => ({ everyMin, dueAt: now + everyMin * 60_000 });

/** What was saved on this phone, or null if there's nothing or it's from another night. */
export function readBombPots(saved: string | null, now: number): BombPots | null {
  if (!saved) return null;
  try {
    const { everyMin, dueAt } = JSON.parse(saved) as Partial<BombPots>;
    if (typeof everyMin !== "number" || typeof dueAt !== "number" || !(everyMin > 0) || !Number.isFinite(dueAt)) return null;
    return now - dueAt > 6 * 3_600_000 ? null : { everyMin, dueAt };
  } catch {
    return null;
  }
}
