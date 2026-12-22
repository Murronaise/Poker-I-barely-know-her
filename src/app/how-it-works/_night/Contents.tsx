"use client";

// The contents, dealt out as playing cards. Tap one to go there, or the deck
// to deal them again. The green line that follows you down lives here too.

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { calm } from "./fx";
import { vars } from "./vars";
import s from "./night.module.css";

const PARTS = [
  { id: "vote", card: "A♠", name: "Say you’re in" },
  { id: "table", card: "2♥", name: "At the table" },
  { id: "phone", card: "3♣", name: "Your phone" },
  // Older links around the app point at #omaha-rules.
  { id: "omaha-rules", card: "4♦", name: "Omaha" },
  { id: "ranks", card: "5♠", name: "What beats what" },
  { id: "settle", card: "6♥", name: "Settle up" },
  { id: "brag", card: "7♣", name: "Brag about it" },
];

function jump(e: MouseEvent, id: string) {
  const part = document.getElementById(id);
  if (!part || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  // Not a new history entry, so Back still leaves the page in one go.
  window.history.replaceState(null, "", `#${id}`);
  part.scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
  part.querySelector("h2")?.focus({ preventScroll: true });
}

export function Contents() {
  const [deal, setDeal] = useState(0);
  return (
    <nav aria-label="Parts of this page" className={`${s.felt} -mx-4 mt-5 px-4 pb-7 pt-6 sm:mx-0 sm:px-6`}>
      <div className={s.dealt}>
        {PARTS.map((part, i) => (
          <a
            key={`${deal}-${part.id}`}
            href={`#${part.id}`}
            onClick={(e) => jump(e, part.id)}
            style={vars({ "--x": i % 4, "--y": Math.floor(i / 4) })}
            className={/[♥♦]/.test(part.card) ? s.redSuit : undefined}
          >
            <b aria-hidden="true">{part.card + "\uFE0E"}</b>
            {part.name}
          </a>
        ))}
        <button
          type="button"
          onClick={() => setDeal(deal + 1)}
          aria-label="Deal the cards again"
          className={`${s.deck} ${s.back}`}
        />
      </div>
    </nav>
  );
}

/** Lights up as far as you've read. */
export function Thread() {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      frame = 0;
      const box = line.current?.getBoundingClientRect();
      if (!box) return;
      const lit = (window.innerHeight * 0.6 - box.top) / box.height;
      line.current?.style.setProperty("--lit", String(Math.max(0, Math.min(1, lit))));
    };
    const soon = () => {
      frame ||= requestAnimationFrame(follow);
    };
    follow();
    // Capture: phones scroll the window, bigger screens scroll <main>.
    window.addEventListener("scroll", soon, { capture: true, passive: true });
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon, { capture: true });
      window.removeEventListener("resize", soon);
    };
  }, []);
  return (
    <div ref={line} aria-hidden="true" className={s.thread}>
      <i />
    </div>
  );
}
