"use client";

// The parts every picture is made of.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cardKey, rankLabel, suitSymbol, type Card } from "@/lib/poker-hand";
import { calm } from "./fx";
import { vars } from "./vars";
import s from "./night.module.css";

// Without this some phones draw ♥ as a red emoji.
const AS_TEXT = "\uFE0E";
const SUIT_WORDS = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };

export type Mark = "use" | "bad" | "off";

/** `mark` rings a card, or fades it out. `from` is its place in the deal, for the delay. */
export function Hand({ cards, mark, from = 0 }: { cards: Card[]; mark?: (card: Card) => Mark | null; from?: number }) {
  return (
    <span className={s.hand}>
      {cards.map((card, i) => {
        const how = mark?.(card);
        return (
          <span
            key={cardKey(card)}
            role="img"
            aria-label={`${rankLabel(card.rank)} of ${SUIT_WORDS[card.suit]}`}
            style={vars({ "--i": from + i })}
            className={`${s.card} ${card.suit === "h" || card.suit === "d" ? s.redSuit : ""} ${how ? s[how] : ""}`}
          >
            {rankLabel(card.rank)}
            <small>{suitSymbol(card.suit) + AS_TEXT}</small>
          </span>
        );
      })}
    </span>
  );
}

export function Stack({ chips, colour, gone = 0 }: { chips: number; colour: string; gone?: number }) {
  return (
    <span aria-hidden="true" className={s.stack} style={vars({ "--c": colour })}>
      {Array.from({ length: chips }, (_, i) => (
        <i key={i} className={i >= chips - gone ? s.gone : undefined} />
      ))}
    </span>
  );
}

/** A number that rolls to its new value, picking up from wherever it had got to. */
export function Rolling({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    if (at.current === value) return;
    const from = at.current;
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const k = calm() ? 1 : Math.min(1, Math.max(0, now - began) / 550);
      at.current = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      setShown(at.current);
      if (k < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

/** "+£12", "−£25". */
export const gain = (n: number) => `${n < 0 ? "−" : n > 0 ? "+" : ""}£${Math.abs(n)}`;

/**
 * The frame round a picture. `play` runs once, a moment after most of it is on
 * screen, unless they've already tapped something in it: tapping first wins.
 */
export function Scene({ play, className = "", children }: { play?: () => void; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const latest = useRef(play);
  useEffect(() => {
    latest.current = play;
  });
  useEffect(() => {
    if (!box.current) return;
    let timer: number | undefined;
    const eye = new IntersectionObserver(
      ([entry]) => {
        // Taller than the screen? Filling half of it counts as reached.
        const screen = entry.rootBounds?.height ?? window.innerHeight;
        if (entry.intersectionRatio < 0.55 && entry.intersectionRect.height < screen * 0.5) return;
        eye.disconnect();
        timer = window.setTimeout(() => {
          if (!touched.current) latest.current?.();
        }, calm() ? 0 : 1100);
      },
      { threshold: [0.1, 0.2, 0.3, 0.4, 0.55] },
    );
    eye.observe(box.current);
    return () => {
      eye.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  return (
    <div
      ref={box}
      data-scene
      className={`${s.scene} ${className}`}
      onClickCapture={() => {
        touched.current = true;
      }}
    >
      {children}
      <span data-chips aria-hidden="true" className="pointer-events-none absolute inset-0" />
    </div>
  );
}
