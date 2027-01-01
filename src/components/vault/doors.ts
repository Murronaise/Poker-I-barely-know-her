// The doors that open between one page and the next. Each is drawn over the page on its own, and the next page is
// loaded underneath while it opens. Phones only, and never with animations switched off: then pages just change.

import { PHONE } from "@/lib/page-moves";

let opening: Promise<void> | null = null;

/** Done once the door that's opening (if one is) has shown the page behind it. Chips wait for it before they pile up. */
export const doorOpening = () => opening ?? Promise.resolve();

export const doorsMove = () =>
  window.matchMedia(PHONE).matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
  !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * Puts a door over the page. `reveal` lets the page behind start, and `finish` fades what's left of the door away.
 * `data-door` stops the pages sliding underneath it (PageMoves).
 */
export function hang(cover: HTMLElement, layer: number, tidy: () => void) {
  const from = window.location.pathname;
  const root = document.documentElement;
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, { position: "fixed", inset: "0", zIndex: String(layer), overflow: "hidden", touchAction: "none" });
  document.body.append(cover);
  root.dataset.door = "";

  let reveal = () => {};
  const mine = new Promise<void>((done) => (reveal = done));
  opening = mine;
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(late);
    reveal();
    if (opening === mine) opening = null;
    delete root.dataset.door;
    cover.style.pointerEvents = "none";
    const gone = () => {
      cover.remove();
      tidy();
    };
    cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" }).finished.then(gone, gone);
  };
  // A page that never comes mustn't leave anybody stuck behind a door.
  const late = setTimeout(finish, 9000);
  return { reveal, finish, arrived: () => window.location.pathname !== from, over: () => over };
}
