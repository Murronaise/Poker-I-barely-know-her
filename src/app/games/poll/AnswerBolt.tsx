"use client";

// The bolt you turn to answer: slide it along to Can't, Maybe or I'm in and let go, tap one of the words, or use the
// arrow keys. It only counts once the handle has dropped into its notch.

import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { RsvpResponse } from "@/lib/polls";
import css from "./polls.module.css";

const WORDS: { value: RsvpResponse; label: string; left: number; on: string }[] = [
  { value: "no", label: "Can't", left: 82, on: "#ff6f61" },
  { value: "maybe", label: "Maybe", left: 195, on: "#ff9f2e" },
  { value: "yes", label: "I'm in", left: 308, on: "#7dff62" },
];
/** Pixels of the drawing (390 across) from the first notch to the next. */
const NOTCH = 113;
const FRAMES = 36;
const clamp = (v: number) => Math.min(2, Math.max(0, v));
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Draws the bolt and moves it. `at`: 0 to 2 along the slot. `down`: 1 with the handle in its notch. It only slides while it's up. */
function makeBolt(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d");
  canvas.width = 780;
  canvas.height = 400;
  const pictures = new Map<string, HTMLImageElement>();
  let at = 1, to = 1, down = 0, speed = 0, held: number | null = null, rests = false, frame = 0, last = 0;
  /** What to do once the person's own answer has dropped in. Kept with the answer, so it can't land on another night. */
  let mine: ((n: number) => void) | null = null;

  const picture = (name: string) => {
    let image = pictures.get(name);
    if (!image) {
      image = new Image();
      image.onload = () => { if (!frame) paint(); };
      image.src = `/vault/polls/${name}.webp`;
      pictures.set(name, image);
    }
    return image;
  };
  const put = (name: string, k: number, alpha = 1) => {
    const image = picture(name);
    if (!g || !image.naturalWidth) return;
    g.globalAlpha = alpha;
    g.drawImage(image, (k % 2) * 780, (k >> 1) * 400, 780, 400, 0, 0, 780, 400);
  };
  const slide = (k: number, alpha?: number) => put(`slide${Math.floor(k / 10)}`, k % 10, alpha);
  function paint() {
    const notch = Math.round(at);
    if (down > 0.06 && Math.abs(at - notch) < 0.01) return put(`lock${notch}`, Math.min(7, Math.max(0, Math.round(down * 8) - 1)));
    const along = (at * FRAMES) / 2;
    const k = Math.floor(along);
    slide(k);
    if (along - k > 0.02 && k < FRAMES) slide(k + 1, along - k);
  }
  const dropped = () => {
    const done = mine;
    mine = null;
    done?.(to);
  };
  const step = (now: number) => {
    const dt = Math.min(32, now - (last || now - 16)) / 1000;
    last = now;
    const away = held !== null ? Math.abs(held - at) > 0.004 : Math.abs(to - at) > 0.004;
    if (away && down > 0) down = Math.max(0, down - dt / 0.15);
    else if (away || Math.abs(speed) > 0.02) {
      speed += ((held ?? to) - at) * (held !== null ? 1400 : 420) * dt;
      speed *= Math.exp(-dt * (held !== null ? 75 : 34));
      at = clamp(at + speed * dt);
      if (held === null && Math.abs(to - at) < 0.006 && Math.abs(speed) < 0.15) { at = to; speed = 0; }
    } else if (held === null) {
      at = to;
      if (rests) down = Math.min(1, down + dt * (1.6 + down * 7));
    }
    paint();
    if (held === null && at === to && (!rests || down === 1)) {
      frame = 0;
      dropped();
      return;
    }
    frame = requestAnimationFrame(step);
  };
  const go = () => {
    if (calm()) {
      at = held ?? to;
      down = held === null && rests ? 1 : 0;
      speed = 0;
      paint();
      if (held === null) dropped();
    } else if (!frame) {
      last = 0;
      frame = requestAnimationFrame(step);
    }
  };
  return {
    /** Where it should sit for the answer already given. Null leaves the handle up, in the middle. */
    show(n: number | null) {
      if (held !== null || mine) return;
      to = n ?? 1;
      rests = n !== null;
      if (!rests) down = 0;
      go();
    },
    /** The person's own answer. */
    choose(n: number, done: (n: number) => void) { held = null; to = n; rests = true; mine = done; go(); },
    drag(n: number) { held = clamp(n); go(); },
    drop() { held = null; },
    at: () => at,
    /** The rest of the pictures, once the page is up. */
    fetch: () => ["lock0", "lock1", "lock2", "slide0", "slide1", "slide2", "slide3"].forEach(picture),
    stop() { cancelAnimationFrame(frame); pictures.forEach((i) => { i.onload = null; }); },
  };
}

export default function AnswerBolt({ answer, night, say, onAnswer }: {
  answer: RsvpResponse | null;
  /** Changes with the night, so the bolt goes to that night's answer. */
  night: string;
  /** The line along the bottom. */
  say: string;
  /** Done once it's saved, or once it's known that it can't be. */
  onAnswer: (response: RsvpResponse) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boltRef = useRef<ReturnType<typeof makeBolt> | null>(null);
  const grab = useRef<{ x: number; at: number; unit: number; moved: boolean } | null>(null);
  const n = answer === null ? null : WORDS.findIndex((w) => w.value === answer);
  const latest = useRef(n);
  useEffect(() => { latest.current = n; });

  useEffect(() => {
    if (!canvasRef.current) return;
    const bolt = makeBolt(canvasRef.current);
    boltRef.current = bolt;
    const later = setTimeout(bolt.fetch, 1200);
    return () => { clearTimeout(later); bolt.stop(); boltRef.current = null; };
  }, []);
  useEffect(() => { boltRef.current?.show(n); }, [n, night]);

  const choose = (to: number) =>
    boltRef.current?.choose(to, (at) => {
      navigator.vibrate?.(12);
      // If it didn't save, or they've moved to another night, the bolt goes to the answer that's really there.
      void onAnswer(WORDS[at].value).then(() => setTimeout(() => boltRef.current?.show(latest.current), 60));
    });

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    boltRef.current?.fetch();
    grab.current = { x: e.clientX, at: boltRef.current?.at() ?? 1, unit: e.currentTarget.clientWidth / 390, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const along = (e: PointerEvent, from: NonNullable<typeof grab.current>) => clamp(from.at + (e.clientX - from.x) / from.unit / NOTCH);
  const onMove = (e: PointerEvent) => {
    const from = grab.current;
    if (!from || (!from.moved && Math.abs(e.clientX - from.x) < 6)) return;
    from.moved = true;
    boltRef.current?.drag(along(e, from));
  };
  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const from = grab.current;
    grab.current = null;
    if (!from) return;
    const tapped = (e.clientX - e.currentTarget.getBoundingClientRect().left) / from.unit;
    choose(Math.round(from.moved ? along(e, from) : clamp((tapped - WORDS[0].left) / NOTCH)));
  };
  // The page was scrolled instead, so that wasn't an answer.
  const onCancel = () => {
    if (grab.current?.moved) { boltRef.current?.drop(); boltRef.current?.show(n); }
    grab.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = /^Arrow(Right|Down)$/.test(e.key) ? 1 : /^Arrow(Left|Up)$/.test(e.key) ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const words = [...e.currentTarget.querySelectorAll("button")];
    words[clamp(words.indexOf(document.activeElement as HTMLButtonElement) + step)]?.focus();
  };

  return (
    <div className={css.bolt} role="radiogroup" aria-label="Can you make it?" onKeyDown={onKey}>
      {WORDS.map((w, i) => (
        <button
          key={w.value}
          type="button"
          role="radio"
          aria-checked={n === i}
          onClick={() => choose(i)}
          style={{ left: `calc(${w.left} * var(--u))`, "--on": w.on } as CSSProperties}
        >
          {w.label}
        </button>
      ))}
      <canvas ref={canvasRef} aria-hidden="true" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel} />
      <p role="status">{say}</p>
    </div>
  );
}
