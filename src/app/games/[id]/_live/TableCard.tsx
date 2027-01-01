"use client";

// One card on the Hand Helper's table. It comes off the pack face down, turns over
// on the way and lands; it turns back when it's covered; and it goes back to the
// pack when it's taken away (inside an AnimatePresence).

import { useEffect, useLayoutEffect, useRef } from "react";
import { animate, usePresence } from "framer-motion";
import { CardFace } from "@/components/vault/CardFace";
import type { Card } from "@/lib/poker-hand";
import { CARD_H, CARD_W, middleOf, warp, type Quad } from "./tableShape";
import s from "./hand-helper.module.css";

/** `turn` is how far over it is: 0 showing its face, 1 its back. */
type Place = { q: Quad; turn: number };

export default function TableCard({
  card,
  to,
  pack,
  down,
  lit,
  faded,
  depth,
  delay,
  k,
  slide,
  still,
}: {
  card: Card;
  to: Quad;
  pack: Quad;
  down: boolean;
  lit: boolean;
  faded: boolean;
  /** Which cards it lies on top of. */
  depth: number;
  /** Seconds to wait, so a row of cards goes one after another. */
  delay: number;
  k: number;
  /** How far a finger has slid it sideways, or null when nobody's holding it. */
  slide: number | null;
  /** No movement at all. */
  still: boolean;
}) {
  const [present, gone] = usePresence();
  const body = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const at = useRef<Place | null>(null);
  const latest = useRef({ k, gone });
  useEffect(() => {
    latest.current = { k, gone };
  });

  const goal = present ? to : pack;
  const turned = present ? (down ? 1 : 0) : 1;
  const where = goal.join();

  useLayoutEffect(() => {
    const paint = ({ q, turn }: Place, height: number) => {
      const card = body.current, under = shadow.current;
      if (!card || !under) return;
      const size = latest.current.k;
      const edge = Math.abs(Math.cos(turn * Math.PI));
      const up = (height + Math.sin(turn * Math.PI) * 24) * size;
      const [cx, cy] = middleOf(q);
      // Turning over is the card getting thinner and then wider again.
      const w = 0.5 + edge / 2;
      const thin = [2, 0, 6, 4].flatMap((b, i) => {
        const a = [0, 2, 4, 6][i];
        return [q[a] * w + q[b] * (1 - w), q[a + 1] * w + q[b + 1] * (1 - w)];
      });
      const lay = (grow: number, dx: number, dy: number) =>
        warp(thin.map((v, i) => (i % 2 ? cy + (v - cy) * grow + dy : cx + (v - cx) * grow + dx)), CARD_W, CARD_H);
      const sideOn = edge < 0.05;
      card.style.opacity = sideOn ? "0" : "1";
      under.style.opacity = sideOn ? "0" : String(0.62 - Math.min(0.3, up / 130));
      card.dataset.down = String(turn > 0.5);
      if (sideOn) return;
      card.style.transform = lay(1 + up / 420, 0, -up);
      under.style.transform = lay(1 + up / 900, up * 0.3, 3 * size + up * 0.45);
    };
    const level = (z: number) => {
      if (body.current) body.current.style.zIndex = String(z);
      if (shadow.current) shadow.current.style.zIndex = String(z);
    };

    const target = where.split(",").map(Number);
    if (slide !== null) {
      at.current = { q: target.map((v, i) => (i % 2 ? v : v + slide)), turn: turned };
      level(40);
      paint(at.current, 20);
      return;
    }
    const from = at.current;
    if (still || (from === null && delay < 0)) {
      at.current = { q: target, turn: turned };
      level(depth);
      paint(at.current, 0);
      if (!present) latest.current.gone?.();
      return;
    }
    const start = from ?? { q: pack, turn: 1 };
    const dealt = from === null;
    const resting = start.q.every((v, i) => Math.abs(v - target[i]) < 0.3);
    const lift = resting ? 0 : dealt ? 44 : present ? 9 : 22;
    level(present ? (dealt ? 50 + depth : depth) : 5);
    paint(start, 0);
    const run = animate(0, 1, {
      duration: resting ? 0.24 : dealt ? 0.48 : 0.34,
      delay: Math.max(0, delay),
      ease: "linear",
      onUpdate: (p) => {
        const e = 1 - (1 - p) ** 3;
        const o = lift ? Math.min(1, Math.max(0, (p - 0.2) / 0.55)) : p;
        at.current = {
          q: target.map((v, i) => start.q[i] + (v - start.q[i]) * e),
          turn: start.turn + (turned - start.turn) * o * o * (3 - 2 * o),
        };
        paint(at.current, lift * Math.sin(Math.PI * p));
      },
      onComplete: () => {
        level(present ? depth : 5);
        if (!present) latest.current.gone?.();
      },
    });
    return () => run.stop();
    // The pack never moves while a card's on its way, and a new delay alone is no reason to move again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where, turned, present, slide, still, depth]);

  return (
    <>
      <div ref={shadow} aria-hidden className={s.shadow} />
      <div ref={body} aria-hidden className={s.card} data-lit={lit || undefined} data-faded={faded || undefined}>
        <CardFace card={card} />
        <span className={`card-back ${s.back}`} />
      </div>
    </>
  );
}
