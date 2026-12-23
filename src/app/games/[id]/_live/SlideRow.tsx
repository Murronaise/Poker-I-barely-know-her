"use client";

// A row of cards you can slide into any order. The card follows your finger, the
// others step aside, and the new order is only handed over once you let go.
// With a keyboard, the left and right arrows move the card you're on.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { cardKey, type Card } from "@/lib/poker-hand";

/** Any further than this is a slide, not a tap. */
const TAP_PX = 6;
const SETTLE_MS = 160;

/** `from` and `to` count the cards in the row, not the spaces. `lefts` is where each one sits. */
type Slide = { from: number; to: number; dx: number; lefts: number[]; settling: boolean };

const nearest = (lefts: number[], x: number) =>
  lefts.reduce((best, left, i) => (Math.abs(left - x) < Math.abs(lefts[best] - x) ? i : best), 0);

export default function SlideRow({
  row,
  label,
  spaceClass,
  onOrder,
  children,
}: {
  row: (Card | null)[];
  label: string;
  spaceClass?: (index: number) => string;
  /** The row's cards in their new order, by cardKey. */
  onOrder: (keys: string[]) => void;
  /** Draws one space. */
  children: (index: number) => ReactNode;
}) {
  const reduceMotion = !!useReducedMotion();
  const [slide, setSlide] = useState<Slide | null>(null);
  // The same again, for handlers that run before the screen has caught up.
  const live = useRef<Slide | null>(null);
  const start = useRef<{ finger: number; x: number; from: number } | null>(null);
  const slid = useRef(false);
  const settle = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  // A card may go in elsewhere while this one settles, so always tell the newest.
  const tell = useRef(onOrder);
  useEffect(() => {
    tell.current = onOrder;
  });

  const places = row.flatMap((card, i) => (card ? [i] : []));
  const keys = places.map((i) => cardKey(row[i]!));
  // If a card has come or gone since the slide began, there's nothing sensible to show.
  const shown = slide?.lefts.length === keys.length ? slide : null;

  const show = (next: Slide | null) => {
    live.current = next;
    setSlide(next);
  };
  const reorder = (from: number, to: number) => {
    const next = [...keys];
    next.splice(to, 0, ...next.splice(from, 1));
    tell.current(next);
  };

  const down = (e: PointerEvent, from: number) => {
    if (live.current) return;
    slid.current = false;
    start.current = e.button === 0 && keys.length > 1 ? { finger: e.pointerId, x: e.clientX, from } : null;
  };

  const cancel = () => {
    start.current = null;
    if (!live.current?.settling) show(null);
  };

  // These are on the row, not the card, so they still arrive if the card goes.
  const move = (e: PointerEvent<HTMLElement>) => {
    if (start.current?.finger !== e.pointerId) return;
    // Let go somewhere else, before it had moved far enough to be a slide.
    if (!e.buttons) return cancel();
    const { x, from } = start.current;
    const pulled = e.clientX - x;
    if (!live.current) {
      if (Math.abs(pulled) < TAP_PX) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      slid.current = true;
    }
    const spaces = e.currentTarget.children;
    const lefts = live.current?.lefts ?? places.map((i) => (spaces[i] as HTMLElement).offsetLeft);
    const home = lefts[from];
    const dx = Math.min(lefts.at(-1)! - home + 14, Math.max(lefts[0] - home - 14, pulled));
    const to = nearest(lefts, home + dx);
    if (to !== (live.current?.to ?? from)) navigator.vibrate?.(6);
    show({ from, to, dx, lefts, settling: false });
  };

  const up = (e: PointerEvent) => {
    if (start.current?.finger !== e.pointerId) return;
    start.current = null;
    const at = live.current;
    if (!at || at.settling) return;
    const { from, to, lefts } = at;
    if (lefts.length !== keys.length) return show(null);
    const finish = () => {
      show(null);
      if (to !== from) reorder(from, to);
    };
    if (reduceMotion) return finish();
    show({ ...at, dx: lefts[to] - lefts[from], settling: true });
    settle.current = window.setTimeout(finish, SETTLE_MS);
  };

  const arrow = (e: KeyboardEvent<HTMLElement>, from: number) => {
    const to = from + (e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0);
    if (to === from || to < 0 || to >= keys.length) return;
    e.preventDefault();
    const card = e.target as HTMLElement;
    reorder(from, to);
    // Moving it in the page takes the keyboard off it.
    requestAnimationFrame(() => card.focus());
  };

  return (
    <div
      role="group"
      aria-label={label}
      className="flex gap-[5px]"
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={(e) => {
        if (start.current?.finger === e.pointerId) cancel();
      }}
      onClickCapture={(e) => {
        // Letting go of a card you've slid isn't a tap on it. (The keyboard's Enter has a detail of 0.)
        if (slid.current && e.detail) e.stopPropagation();
        slid.current = false;
      }}
    >
      {row.map((card, i) => {
        const className = `relative inline-flex shrink-0 ${spaceClass?.(i) ?? ""}`;
        if (!card) {
          return (
            <span key={`empty${i}`} className={className}>
              {children(i)}
            </span>
          );
        }
        const n = places.indexOf(i);
        const lifted = shown?.from === n;
        const held = lifted && !shown?.settling;
        let x = 0;
        if (shown) {
          const { from, to, lefts } = shown;
          if (lifted) x = shown.dx;
          else if (n > from && n <= to) x = lefts[n - 1] - lefts[n];
          else if (n < from && n >= to) x = lefts[n + 1] - lefts[n];
        }
        return (
          <span
            key={cardKey(card)}
            className={`${className} rounded-[8px] select-none [touch-action:pan-y] [-webkit-touch-callout:none] ${held ? "shadow-[0_10px_18px_rgba(0,0,0,0.6)]" : ""}`}
            style={
              shown
                ? {
                    transform: `translateX(${x}px)${held ? " translateY(-5px) scale(1.08)" : ""}`,
                    transition: reduceMotion || held ? undefined : `transform ${SETTLE_MS}ms ease-out`,
                    zIndex: lifted ? 5 : undefined,
                  }
                : undefined
            }
            onPointerDown={(e) => down(e, n)}
            onKeyDown={(e) => arrow(e, n)}
          >
            {children(i)}
          </span>
        );
      })}
    </div>
  );
}
