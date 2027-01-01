"use client";

// The night's own drawer, open: everyone's chips in the tin, green for up, red and black for down, with the amount
// over each in words. Whole pounds up here; to the penny in the list underneath.

import { useEffect, useRef } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import { doorOpening } from "./doors";
import css from "./drawer.module.css";

const WIDE = 390;
/** What's inside the tin where the chips stand. */
const INSIDE = 366;
const TALLEST = 34;
const LIFT = 3.45;
const FLOOR = 309;
/** How far over the chips a face and its amount start. */
const HEAD = 76;
const GROW_MS = 900;

const load = (src: string) => Object.assign(new Image(), { src });

export default function NightDrawer({
  rows,
  avatarMap,
  me,
  pot,
  where,
}: {
  /** Best first. */
  rows: { name: string; net: number; /** A points night: what they ended with sets the height, and its own words go over it. */ chips?: number; words?: string }[];
  avatarMap: Record<string, string>;
  /** Lower-cased names the viewer plays under. */
  me: string[];
  pot: string;
  where: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tops = useRef<(HTMLDivElement | null)[]>([]);
  const step = Math.max(43, Math.min(60, INSIDE / rows.length));
  const width = Math.max(WIDE, rows.length * step + 24);
  const x = (i: number) => width / 2 + (i - (rows.length - 1) / 2) * step;
  const heights = rows.map((r) => r.chips ?? Math.abs(r.net));
  const most = Math.max(1, ...heights);
  const chips = rows.map((r, i) => (r.chips === 0 ? 0 : Math.max(1, Math.round((heights[i] / most) * TALLEST))));
  const amounts = rows.map((r) => r.words ?? formatMoney(Math.round(r.net), { signed: true, short: true }));
  // Neighbours that would touch take turns on two lines.
  const touch = (words: string[], letter: number) => words.some((w, i) => i > 0 && ((w.length + words[i - 1].length) / 2) * letter + 5 > step);
  const twoNames = touch(rows.map((r) => r.name), 7.8);
  const twoAmounts = touch(amounts, 8.4);
  // The names at the two ends stay on the page.
  const nameAt = (i: number, name: string) => {
    const half = Math.min(name.length * 7.8, (twoNames ? 2 : 1) * step - 4) / 2 + 6;
    return Math.min(Math.max(x(i), half), width - half);
  };
  const shape = JSON.stringify([rows.map((r) => [r.net, r.chips]), width]);

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const win = [0, 1, 2].map((i) => load(`/vault/low-win${i}.webp`));
    const lose = [0, 1, 2].map((i) => load(`/vault/low-lose${i}.webp`));
    const tall = FLOOR + 20;
    c.width = width * 3;
    c.height = tall * 3;
    let frame = 0;
    let from = 0;
    const paint = (now: number) => {
      from ||= now;
      const t = still ? 1 : Math.min(1, (now - from) / GROW_MS);
      const grown = 1 - (1 - t) ** 3;
      g.setTransform(3, 0, 0, 3, 0, 0);
      g.clearRect(0, 0, width, tall);
      rows.forEach((r, i) => {
        const count = Math.max(Math.min(1, chips[i]), Math.round(chips[i] * grown));
        const pics = r.net < 0 ? lose : win;
        g.fillStyle = "#0008";
        g.beginPath();
        g.ellipse(x(i) + 4, FLOOR - 1, 25, 7, 0, 0, 7);
        g.fill();
        for (let k = 0; k < count; k++) {
          const pic = pics[(k * 7 + i) % 3];
          if (pic.naturalWidth) g.drawImage(pic, x(i) - 25 + Math.sin(i * 17 + k * 7.3) * 0.9, FLOOR - 15.5 - k * LIFT, 50, 23.5);
        }
        const top = tops.current[i];
        if (top) {
          top.style.transform = `translateY(calc(${FLOOR - HEAD - count * LIFT} * var(--u)))`;
          top.style.opacity = "1";
        }
      });
      if (t < 1) frame = requestAnimationFrame(paint);
    };
    let gone = false;
    void Promise.all([doorOpening(), ...[...win, ...lose].map((p) => p.decode().catch(() => {}))]).then(() => {
      if (!gone) frame = requestAnimationFrame(paint);
    });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- everything drawn comes from the results
  }, [shape]);

  return (
    <div className={css.wall}>
      <div className={css.scene} data-tin="">
        {/* eslint-disable-next-line @next/next/no-img-element -- it's the drawer itself, at its own size */}
        <img src="/vault/night/tin.webp" alt="" className={css.tin} fetchPriority="high" />
        <p className={css.pot}>
          <b data-long={pot.length > 7 || undefined}>{pot}</b>
          <span>{where}</span>
        </p>
        <div className={css.shelf} data-slides={width > WIDE || undefined} tabIndex={width > WIDE ? 0 : undefined} role={width > WIDE ? "group" : undefined} aria-label={width > WIDE ? "Everyone's chips" : undefined}>
          <div className={css.stacks} style={{ width: `calc(${width} * var(--u))` }} aria-hidden="true">
            <canvas ref={canvas} style={{ height: `calc(${FLOOR + 20} * var(--u))` }} />
            {rows.map((r, i) => (
              <div key={r.name}>
                <div
                  ref={(e) => {
                    tops.current[i] = e;
                  }}
                  className={css.who}
                  style={{ left: `calc(${x(i)} * var(--u))`, opacity: 0 }}
                >
                  <b data-tone={Math.round(r.net) < 0 ? "down" : Math.round(r.net) > 0 ? "up" : undefined} data-long={amounts[i].length > 5 || undefined} data-high={(twoAmounts && i % 2 === 1) || undefined}>
                    {amounts[i]}
                  </b>
                  <span className={css.face} data-me={me.includes(r.name.toLowerCase()) || undefined}>
                    <PlayerAvatar name={r.name} avatarUrl={avatarMap[r.name]} size={40} festiveHat="none" />
                  </span>
                </div>
                <span
                  className={css.name}
                  data-low={(twoNames && i % 2 === 1) || undefined}
                  style={{ left: `calc(${nameAt(i, r.name)} * var(--u))`, maxWidth: `calc(${(twoNames ? 2 : 1) * step - 4} * var(--u))` }}
                >
                  {r.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
