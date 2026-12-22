// Chips that fly and chips that burst. Each is a throwaway element in the
// scene's own chip layer (see <Scene>), removed when its flight is over, so
// React never has to know. Nothing moves for people who've asked for less.

import s from "./night.module.css";

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const CHIP = 28;
const BURST = ["#16a34a", "#22d3ee", "#ef4444", "#facc15"];

const layerFor = (el: Element) => el.closest("[data-scene]")?.querySelector("[data-chips]") ?? null;

/** Where a chip has to sit in the layer to be centred on `el`. */
function over(el: Element, layer: Element): [number, number] {
  const a = el.getBoundingClientRect();
  const b = layer.getBoundingClientRect();
  return [a.left + a.width / 2 - b.left - CHIP / 2, a.top + a.height / 2 - b.top - CHIP / 2];
}

function launch(layer: Element, colour: string, frames: Keyframe[], timing: KeyframeAnimationOptions) {
  const chip = document.createElement("i");
  chip.className = `${s.chip} ${s.flying}`;
  chip.style.setProperty("--c", colour);
  layer.append(chip);
  chip.animate(frames, { fill: "both", ...timing }).onfinish = () => chip.remove();
}

export function flyChip(from: Element | null, to: Element | null, colour: string, delay = 0) {
  const layer = to && layerFor(to);
  if (!from || !layer || calm()) return;
  const [ax, ay] = over(from, layer);
  const [bx, by] = over(to, layer);
  launch(
    layer,
    colour,
    [
      { transform: `translate(${ax}px,${ay}px) scale(.7)`, opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { transform: `translate(${(ax + bx) / 2}px,${Math.min(ay, by) - 34}px) rotate(200deg)`, offset: 0.5 },
      { transform: `translate(${bx}px,${by}px) rotate(380deg) scale(.8)`, opacity: 1, offset: 0.93 },
      { transform: `translate(${bx}px,${by}px) rotate(380deg) scale(.5)`, opacity: 0 },
    ],
    { duration: 640, delay, easing: "cubic-bezier(.4,.1,.3,1)" },
  );
}

export function burstChips(at: Element | null) {
  const layer = at && layerFor(at);
  if (!layer || calm()) return;
  const [x, y] = over(at, layer);
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI * 2 * i) / 16;
    const reach = 60 + (i % 3) * 30;
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach;
    launch(
      layer,
      BURST[i % BURST.length],
      [
        { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 1 },
        { transform: `translate(${x + dx}px,${y + dy - 24}px) rotate(${i * 50}deg) scale(.85)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x + dx * 1.2}px,${y + dy + 90}px) rotate(${i * 90}deg) scale(.7)`, opacity: 0 },
      ],
      { duration: 1100, easing: "cubic-bezier(.2,.7,.4,1)" },
    );
  }
}

/** A ring out from a button, when the page presses it for you. */
export function pressed(button: Element | null) {
  if (!button || calm()) return;
  button.animate([{ boxShadow: "0 0 0 0 #fffc" }, { boxShadow: "0 0 0 16px #fff0" }], { duration: 600 });
}
