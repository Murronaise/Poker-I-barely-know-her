// Where each photo stands on the wheel. `pos` is how far round it is: 2.5 is halfway between the third and the fourth.

export const wrap = (v: number, n: number) => ((v % n) + n) % n;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The short way round from one photo to another: minus is back. */
export function turnsTo(to: number, from: number, n: number): number {
  const d = wrap(to - from, n);
  return d > n / 2 ? d - n : d;
}

/** Fewer than this can't fill a whole wheel, so they stand in an arc at the front. */
const FULL = 7;

export function placeOnWheel(i: number, pos: number, n: number) {
  const off = turnsTo(i, pos, n);
  const far = Math.abs(off);
  const step = n >= FULL ? 360 / n : 45;
  // A bigger crowd stands on a bigger wheel, so nobody overlaps.
  const r = Math.max(300, 103 / Math.sin((step * Math.PI) / 360));
  const turned = (far * step) / 40;
  const u = (v: number) => `calc(${v.toFixed(1)} * var(--u))`;
  return {
    transform: `translateZ(${u(45 - r)}) rotateY(${(off * step).toFixed(2)}deg) translateZ(${u(r)})`,
    // Edge-on they're only slivers, so they go. In an arc, they go before they'd swap sides.
    opacity: Number((n >= FULL ? clamp(Math.abs(turned - 2) * 2.6 - 0.5, 0, 1) : n === 1 ? 1 : clamp((Math.min(2, n / 2) - far) * 2.6, 0, 1)).toFixed(2)),
    light: Number(clamp(1.06 - turned * 0.3, 0.2, 1).toFixed(2)),
    z: 100 - Math.round(far * 10),
    near: far < 1.6,
  };
}
