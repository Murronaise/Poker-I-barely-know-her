"use client";

// Everyone's year in chips: green for up, red and black for down, growing and shrinking as you move through the
// year. The figure over each stack says it in words too, so it never rests on the colour.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Play } from "lucide-react";
import { formatMoneyPence } from "@/lib/money";
import { formatGameDate } from "@/lib/format";
import { leadAfter, leadGap, type YearOnHome } from "./home-year";
import { doorOpening } from "@/components/vault/doors";
import css from "./home.module.css";

const WIDE = 390;
/** Room for each stack. Nine are squeezed in; ten or more slide sideways. */
const stepFor = (players: number) => (players === 9 ? 43.1 : 48.45);
/** Chips in the tallest stack, and how far each one lifts the next. */
const TALLEST = 40;
const LIFT = 3.45;
const FLOOR = 232;
const REPLAY_MS = 170;

const pictures = (kind: "win" | "lose") => [0, 1, 2].map((i) => `/vault/low-${kind}${i}.webp`);
/** Whole pounds: there's only room for a few figures over a stack. The exact amount is on Leaderboards, and read out. */
const short = (pence: number) => formatMoneyPence(Math.round(pence / 100) * 100, { signed: true, short: true });

export function useChipStacks({ onHome, me, avatarMap }: { onHome: YearOnHome; me: string | null; avatarMap: Record<string, string> }) {
  const { nights, table } = onHome;
  const [night, setNight] = useState(nights.length);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  const tops = useRef<(HTMLDivElement | null)[]>([]);
  const names = useRef<(HTMLSpanElement | null)[]>([]);
  const shown = useRef<number[]>([]);
  const replay = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const [twoLines, setTwoLines] = useState(false);

  const STEP = stepFor(table.length);
  const width = Math.max(WIDE, Math.ceil(table.length * STEP + 2));
  const x = (i: number) => (width - table.length * STEP) / 2 + (i + 0.5) * STEP;
  const most = Math.max(1, ...table.map((p) => Math.abs(p.net)));

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const load = (src: string) => {
      const img = new Image();
      img.src = src;
      return img;
    };
    const win = pictures("win").map(load);
    const lose = pictures("lose").map(load);
    const goal = table.map((p) => p.after[night] ?? 0);
    if (shown.current.length !== goal.length) shown.current = goal.map(() => 0);
    const now = shown.current;
    if (still) goal.forEach((v, i) => (now[i] = v));
    c.width = width * 3;
    c.height = 270 * 3;
    const unit = most / TALLEST;
    const paint = () => {
      g.setTransform(3, 0, 0, 3, 0, 0);
      g.clearRect(0, 0, width, 270);
      table.forEach((_, i) => {
        const v = now[i];
        const count = Math.round(Math.min(TALLEST * 1.6, Math.max(1, Math.abs(v) / unit)));
        const chips = v < 0 ? lose : win;
        g.fillStyle = "#0007";
        g.beginPath();
        g.ellipse(x(i) + 3, FLOOR - 1, 25, 6.5, 0, 0, 7);
        g.fill();
        for (let k = 0; k < count; k++) {
          const chip = chips[(k * 7 + i) % 3];
          if (chip.complete && chip.naturalWidth) g.drawImage(chip, x(i) - 27 + Math.sin(i * 17 + k * 7.3) * 0.9, FLOOR - 15.5 - k * LIFT, 54, 25);
        }
        const top = tops.current[i];
        if (!top) return;
        const b = top.firstElementChild as HTMLElement;
        const words = short(v);
        if (b.textContent !== words) {
          b.textContent = words;
          b.className = Math.round(v / 100) < 0 ? "text-[#FF6F61]" : Math.round(v / 100) > 0 ? "text-[#7DFF62]" : "text-[#C9C4B8]";
        }
        top.style.transform = `translateY(calc(${FLOOR + 20 - 78 - count * LIFT} * var(--u)))`;
        top.style.opacity = "1";
      });
    };
    let frame = 0;
    let last = 0;
    const step = (t: number) => {
      const dt = Math.min(50, t - (last || t));
      last = t;
      let moving = false;
      goal.forEach((v, i) => {
        const d = v - now[i];
        if (!d) return;
        moving = true;
        now[i] = Math.abs(d) <= most / 400 ? v : now[i] + Math.sign(d) * Math.min(Math.abs(d), Math.max((most / 2000) * dt, (Math.abs(d) * dt) / 260));
      });
      paint();
      if (moving) frame = requestAnimationFrame(step);
    };
    let gone = false;
    void Promise.all([doorOpening(), ...[...win, ...lose].map((i) => i.decode().catch(() => {}))]).then(() => {
      if (!gone) frame = requestAnimationFrame(step);
    });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- x and width come from the table
  }, [table, night, most]);

  // Names that would touch: every other one drops to a second line.
  useLayoutEffect(() => {
    const check = () => {
      const unit = (canvas.current?.getBoundingClientRect().width ?? 0) / width;
      const w = names.current.map((e) => (e ? e.scrollWidth / (unit || 1) : 0));
      setTwoLines(w.some((a, i) => i < w.length - 1 && (a + w[i + 1]) / 2 + 3 > STEP));
    };
    check();
    void document.fonts?.ready.then(check);
  }, [table, width, STEP]);

  // More than fit: start with your own stack in the middle.
  useEffect(() => {
    const e = shelf.current;
    const mine = table.findIndex((p) => p.name === me);
    if (e && mine >= 0 && width > WIDE) e.scrollLeft = (x(mine) / width) * e.scrollWidth - e.clientWidth / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [me, table]);

  useEffect(() => () => clearInterval(replay.current), []);

  if (!table.length) return { stacks: null, race: null };

  const lead = leadGap(table, night);
  const words = `${leadAfter(table, night)}${lead ? formatMoneyPence(lead) : ""}`;
  const when = (k: number) => formatGameDate(nights[k - 1].date);

  const play = () => {
    clearInterval(replay.current);
    let k = 1;
    setNight(k);
    replay.current = setInterval(() => {
      k += 1;
      if (k > nights.length) return clearInterval(replay.current);
      setNight(k);
    }, Math.max(REPLAY_MS, 2400 / nights.length));
  };

  return {
    stacks: (
      <div ref={shelf} className={css.shelf}>
        <div className={css.stacks} style={{ width: `calc(${width} * var(--u))` }}>
          <canvas ref={canvas} aria-hidden="true" />
          {table.map((p, i) => (
            <div key={p.name}>
              <div
                ref={(e) => {
                  tops.current[i] = e;
                }}
                className={css.who}
                style={{ left: `calc(${x(i)} * var(--u))`, opacity: 0 }}
                aria-hidden="true"
              >
                <b />
                <span className={css.face} data-me={p.name === me ? "" : undefined}>
                  <PlayerAvatar name={p.name} avatarUrl={avatarMap[p.name]} size={40} festiveHat="none" />
                </span>
              </div>
              <span
                ref={(e) => {
                  names.current[i] = e;
                }}
                className={css.name}
                data-two={twoLines ? "" : undefined}
                data-low={twoLines && i % 2 ? "" : undefined}
                style={{ left: `calc(${x(i)} * var(--u))` }}
              >
                {p.name}
                <span className="sr-only">, {formatMoneyPence(p.after[night] ?? 0, { signed: true })}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
    race:
      nights.length > 1 ? (
        <section aria-label="Season race">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 className="text-[19px] font-bold">Season race</h2>
            <button type="button" onClick={play} className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-[#7DFF62]">
              <Play size={22} aria-hidden="true" />
              Replay
            </button>
          </div>
          <input
            type="range"
            className={css.slider}
            min={1}
            max={nights.length}
            value={night}
            aria-label="Move through the year"
            aria-valuetext={when(night)}
            onChange={(e) => {
              clearInterval(replay.current);
              setNight(Number(e.target.value));
            }}
          />
          <p className="text-[15px] text-[#C9C4B8]">
            {when(night)}. {words}.
          </p>
        </section>
      ) : null,
  };
}
