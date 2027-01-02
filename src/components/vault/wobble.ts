// A card that can be turned rocks from side to side once, just after its page has slid in, so people can see it moves.

const WAIT = 750;
const LASTS = 1700;

/** How far it's leaning, from -1 to 1, at `p` of the way through: right, left, a bit less each time, then still. */
export const leanAt = (p: number) => (p <= 0 || p >= 1 ? 0 : Math.sin(p * Math.PI * 4) * (1 - p) ** 1.4);

/** `lean` is given -1 to 1. Returns what stops it, for when a finger gets there first. Never with animations switched off. */
export function wobble(card: HTMLElement, lean: (x: number) => void) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  let frame = 0;
  let start = 0;
  const end = () => {
    delete card.dataset.held;
    lean(0);
  };
  const step = (now: number) => {
    start ||= now;
    const p = (now - start) / LASTS;
    if (p >= 1) return end();
    card.dataset.held = ""; // follows exactly, rather than easing after it
    lean(leanAt(p));
    frame = requestAnimationFrame(step);
  };
  const wait = setTimeout(() => { frame = requestAnimationFrame(step); }, WAIT);
  return () => {
    clearTimeout(wait);
    cancelAnimationFrame(frame);
    if (start) end();
    start = 0;
  };
}
