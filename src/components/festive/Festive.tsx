"use client";

// The festive look: fairy lights, snow, Santa hats and a present on Home. It
// comes on by itself every December (src/lib/festive.ts) and draws nothing for
// the rest of the year. The artwork is in public/festive, made by
// scripts/draw-festive.mjs. None of it takes taps or gets read aloud.
//
// The live table can be dressed for Halloween or a birthday too (see
// src/lib/table-looks.ts): then the lights and hats change to suit, on the
// table, watch and TV screens only. That artwork is in public/looks.

import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { usePathname } from "@/lib/groups/nav";
import { isSnowFree, shouldSnow, SNOW_SECONDS } from "@/lib/festive";
import { useFestive, useHat, useNight } from "@/lib/use-festive";
import styles from "./festive.module.css";

/** Hangs along the bottom edge of the top bar. */
export function FestiveLights() {
  const night = useNight();
  if (!night) return null;
  // Pumpkins and bats, or bunting: one picture, nothing that twinkles.
  if (night !== "christmas") return <div aria-hidden="true" className={`${styles.lights} ${styles[night]}`} />;
  return <div aria-hidden="true" className={styles.lights}><i /><i /><i /><i /></div>;
}

/**
 * Tonight's hat: Santa's, a witch's or a party hat. Put it inside a `relative`
 * box and it sits on top, whatever the size. Give it a name when it's a
 * player's, because on a birthday only one of them wears one.
 */
export function NightHat({ name, gold = false }: { name?: string; gold?: boolean }) {
  const night = useHat(name);
  if (!night) return null;
  const kind = night !== "christmas" ? styles[night] : gold ? styles.gold : "";
  return <span aria-hidden="true" className={`${styles.hat} ${kind}`} />;
}

/** Extra space above a photo whose hat would cover the words over it. */
export function HatRoom({ className }: { className: string }) {
  const festive = useFestive();
  if (!festive) return null;
  return <span aria-hidden="true" className={`block shrink-0 ${className}`} />;
}

/** Put away when there's a hat in its place: a winner's crown. */
export function OffSeason({ name, children }: { name?: string; children: ReactNode }) {
  return useHat(name) ? null : children;
}

/** Settled snow along the top edge of a `relative` box that doesn't clip. */
export function SnowCap({ kind = "card" }: { kind?: "card" | "step" | "bar" }) {
  const festive = useFestive();
  if (!festive) return null;
  return <span aria-hidden="true" className={`${styles.cap} ${styles[kind]}`} />;
}

/** Ribbon and bow for a small `relative isolate` tile. */
export function PresentRibbon() {
  const festive = useFestive();
  if (!festive) return null;
  return <><span aria-hidden="true" className={styles.ribbon} /><span aria-hidden="true" className={styles.bow} /></>;
}

const SUITS = ["spade", "heart", "club", "diamond"] as const;

// The same snowfall every time, worked out once: 26 specks, 14 bigger dots and
// 9 snowflakes with card suits on their tips.
const FLAKES = (() => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 49 }, (_, i) => {
    const kind = i < 26 ? 0 : i < 40 ? 1 : 2;
    const size = [3 + random() * 1.8, 5 + random() * 2.5, 30 + random() * 16][kind];
    const fall = [6 + random() * 1.6, 4.6 + random() * 1.5, 5.4 + random() * 1.6][kind];
    return {
      suit: kind === 2 ? SUITS[i % 4] : null,
      drop: { left: `${((i * 61.8 + random() * 14) % 97).toFixed(1)}%`, opacity: [0.7, 0.9, 0.8][kind], "--fall": `${fall.toFixed(1)}s`, "--wait": `${(((i * 0.618) % 1) * 3.2).toFixed(2)}s` } as CSSProperties,
      shape: { width: size.toFixed(1) + "px", height: size.toFixed(1) + "px", "--sway": `${(2.4 + random() * 2.5).toFixed(1)}s` } as CSSProperties,
    };
  });
})();

const LAST_SNOW = "poker-tracker:last-snow";

function lastSnowAt(): number | null {
  try {
    return Number(sessionStorage.getItem(LAST_SNOW)) || null;
  } catch {
    return null;
  }
}

/** Snows for a few seconds when the app is opened, then clears itself away. */
export function FestiveSnow() {
  const festive = useFestive();
  const pathname = usePathname();
  const [snowing, setSnowing] = useState(false);

  // Before the first paint, so settled snow doesn't show and then vanish.
  useLayoutEffect(() => {
    if (!festive || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const page = document.documentElement;
    let begin: ReturnType<typeof setTimeout> | undefined;
    let end: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      if (document.visibilityState !== "visible" || isSnowFree(window.location.pathname)) return;
      if (!shouldSnow(lastSnowAt(), Date.now())) return;
      clearTimeout(begin);
      clearTimeout(end);
      page.setAttribute("data-snowing", "");
      begin = setTimeout(() => {
        try {
          sessionStorage.setItem(LAST_SNOW, String(Date.now()));
        } catch {
          // Private browsing: it may just snow again next time.
        }
        setSnowing(true);
      });
      end = setTimeout(() => {
        page.removeAttribute("data-snowing");
        setSnowing(false);
      }, SNOW_SECONDS * 1000);
    };
    open();
    document.addEventListener("visibilitychange", open);
    return () => {
      document.removeEventListener("visibilitychange", open);
      clearTimeout(begin);
      clearTimeout(end);
      page.removeAttribute("data-snowing");
    };
  }, [festive]);

  if (!snowing || isSnowFree(pathname)) return null;
  return (
    <div aria-hidden="true" data-still="snow" className={styles.snow}>
      {FLAKES.map(({ suit, drop, shape }, i) => (
        <b key={i} style={drop}>
          <i className={suit ? styles.flake : styles.dot} style={suit ? { ...shape, backgroundImage: `url(/festive/flake-${suit}.svg)` } : shape} />
        </b>
      ))}
    </div>
  );
}
