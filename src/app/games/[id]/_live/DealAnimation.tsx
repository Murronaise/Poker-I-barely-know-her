"use client";

// UI-14: a one-time "cards dealt" flourish when a live game starts. A little
// deck of card backs appears in the middle of the screen, then four cards go
// out to every player, one at a time round the table like a real Omaha deal.
// Each card sails to that player's avatar, lands with a small fan, and fades,
// and a green ring pulses on the avatar as their first card arrives.
//
// It sits on top of the table but ignores taps (the host can start working
// straight away; this is a flourish, not a gate) and removes itself when it's
// done. Skipped entirely for people who've asked their device for reduced
// motion. Whether it plays at all (once per game, never on a reload) is
// decided by the caller via lib/deal-animation.ts.

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  DEAL_TARGET_ATTR,
  CARDS_PER_PLAYER,
  CARD_FLIGHT_S,
  cardDelay,
  dealDurationMs,
} from "@/lib/deal-animation";
import { useFestive } from "@/lib/use-festive";

const CARD_W = 30;
const CARD_H = 42;
const EDGE = 28; // keep cards on screen when a player's row is scrolled off

type Point = { x: number; y: number };

/** Where each player's avatar is on screen, relative to the deck; null = unknown. */
function measureTargets(names: string[], origin: Point): Point[] {
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  return names.map((name, i) => {
    // The phone card and the tablet row both carry the attribute; only one is
    // visible, so take whichever has a real size.
    const wrappers = Array.from(
      document.querySelectorAll<HTMLElement>(`[${DEAL_TARGET_ATTR}]`),
    ).filter((el) => el.getAttribute(DEAL_TARGET_ATTR) === name);
    for (const wrapper of wrappers) {
      const avatar = (wrapper.firstElementChild as HTMLElement | null) ?? wrapper;
      const r = avatar.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cx = Math.min(vw - EDGE, Math.max(EDGE, r.left + r.width / 2));
      // A long roster runs below the fold: cards for those players head to the
      // nearest screen edge instead of flying off into nothing.
      const cy = Math.min(vh - EDGE, Math.max(EDGE, r.top + r.height / 2));
      return { x: cx - origin.x, y: cy - origin.y };
    }
    // No visible row (e.g. results screen up): fan out in a ring instead.
    const angle = (i / Math.max(1, names.length)) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.cos(angle) * 140, y: Math.sin(angle) * 110 };
  });
}

const PLAIN_BACK = {
  background:
    "repeating-linear-gradient(45deg, rgba(57,255,20,0.14) 0 3px, transparent 3px 6px), linear-gradient(145deg, #12301f 0%, #0b1a14 100%)",
  border: "1.5px solid rgba(57,255,20,0.75)",
  boxShadow:
    "0 3px 10px rgba(0,0,0,0.55), 0 0 12px rgba(57,255,20,0.25), inset 0 0 0 2px rgba(14,17,23,0.85)",
};

// December's Christmas jumper. The red shows while the pattern loads.
const JUMPER_BACK = {
  background: "#b31b30 url(/festive/jumper.svg) center / 100% 100% no-repeat",
  border: "1.5px solid #f3efe6",
  boxShadow: "0 4px 12px rgba(0,0,0,0.6)",
};

function CardBack({ className = "" }: { className?: string }) {
  const festive = useFestive();
  return (
    <span
      className={`block rounded-[5px] ${className}`}
      style={{ width: CARD_W, height: CARD_H, ...(festive ? JUMPER_BACK : PLAIN_BACK) }}
    />
  );
}

export default function DealAnimation({
  names,
  onDone,
}: {
  names: string[];
  onDone?: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const [origin, setOrigin] = useState<Point | null>(null);
  const [targets, setTargets] = useState<Point[] | null>(null);
  const [show, setShow] = useState(true);
  // Freeze the roster: someone added mid-deal shouldn't restart the show.
  const [frozenNames] = useState(names);
  const count = frozenNames.length;
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  // Measure after the first layout so the roster rows exist.
  useEffect(() => {
    if (reduceMotion) return;
    const raf = requestAnimationFrame(() => {
      const o = { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
      setOrigin(o);
      setTargets(measureTargets(frozenNames, o));
    });
    return () => cancelAnimationFrame(raf);
  }, [frozenNames, reduceMotion]);

  useEffect(() => {
    const t = setTimeout(
      () => {
        setShow(false);
        doneRef.current?.();
      },
      reduceMotion ? 0 : dealDurationMs(count) + 100,
    );
    return () => clearTimeout(t);
  }, [reduceMotion, count]);

  if (!show || reduceMotion || !origin || !targets) return null;

  const lastLeaves = cardDelay(count - 1, CARDS_PER_PLAYER - 1, count);
  const deckLife = lastLeaves + 0.2; // seconds the deck stays on screen

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
      data-testid="deal-animation"
    >
      <div className="absolute" style={{ left: origin.x, top: origin.y }}>
        {/* The deck: a small offset stack that pops in, then thins out and
            vanishes as the last card leaves it. */}
        <motion.div
          className="absolute"
          style={{ marginLeft: -CARD_W / 2, marginTop: -CARD_H / 2 }}
          initial={{ opacity: 0, scale: 0.5, y: 14 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.5, 1.08, 1, 0.85], y: [14, 0, 0, 0] }}
          transition={{
            duration: deckLife + 0.25,
            times: [0, 0.12, (deckLife - 0.05) / (deckLife + 0.25), 1],
            ease: "easeOut",
          }}
        >
          {[3, 2, 1, 0].map((layer) => (
            <span key={layer} className="absolute left-0 top-0" style={{ transform: `translate(${layer * -1.5}px, ${layer * -1.5}px)` }}>
              <CardBack />
            </span>
          ))}
          <span className="block" style={{ width: CARD_W, height: CARD_H }} />
        </motion.div>

        {frozenNames.map((name, seat) => {
          const t = targets[seat];
          const firstLands = cardDelay(seat, 0, count) + CARD_FLIGHT_S * 0.8;
          return (
            <div key={name}>
              {/* Ring that pulses on the avatar as their first card lands. */}
              <motion.span
                className="absolute rounded-full"
                style={{
                  left: t.x,
                  top: t.y,
                  width: 56,
                  height: 56,
                  marginLeft: -28,
                  marginTop: -28,
                  border: "2px solid #39FF14",
                  boxShadow: "0 0 18px rgba(57,255,20,0.55), inset 0 0 12px rgba(57,255,20,0.25)",
                }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: [0, 0.95, 0], scale: [0.6, 1, 1.45] }}
                transition={{ duration: 0.6, delay: firstLands, ease: "easeOut", times: [0, 0.3, 1] }}
              />
              {Array.from({ length: CARDS_PER_PLAYER }, (_, round) => {
                // Each round's card lands a touch off the last, so the four
                // end up as a tiny fan on the avatar rather than one pile.
                const fan = round - (CARDS_PER_PLAYER - 1) / 2;
                const endX = t.x + fan * 5;
                const endY = t.y + Math.abs(fan) * 1.5;
                const endRot = fan * 11;
                const startRot = (seat % 2 === 0 ? -1 : 1) * (6 + round * 3);
                const delay = cardDelay(seat, round, count);
                const total = CARD_FLIGHT_S + 0.35;
                return (
                  <motion.div
                    key={round}
                    className="absolute"
                    style={{ marginLeft: -CARD_W / 2, marginTop: -CARD_H / 2 }}
                    initial={{ x: 0, y: 0, rotate: startRot, scale: 1, opacity: 0 }}
                    animate={{
                      x: [0, endX],
                      y: [0, endY],
                      // Spin as it flies, settle at the fan angle.
                      rotate: [startRot, endRot + (seat % 2 === 0 ? 180 : -180), endRot],
                      // Shrinks as it "drops" onto the avatar, then fades.
                      scale: [1, 1.1, 0.62, 0.55],
                      opacity: [0, 1, 1, 0],
                    }}
                    transition={{
                      x: { delay, duration: CARD_FLIGHT_S, ease: [0.22, 0.8, 0.3, 1] },
                      y: { delay, duration: CARD_FLIGHT_S, ease: [0.22, 0.8, 0.3, 1] },
                      rotate: { delay, duration: CARD_FLIGHT_S, times: [0, 0.6, 1], ease: "easeOut" },
                      scale: {
                        delay,
                        duration: total,
                        times: [0, 0.15, CARD_FLIGHT_S / total, 1],
                        ease: "easeOut",
                      },
                      opacity: {
                        delay,
                        duration: total,
                        times: [0, 0.06, CARD_FLIGHT_S / total + 0.1, 1],
                      },
                    }}
                  >
                    <CardBack />
                  </motion.div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
