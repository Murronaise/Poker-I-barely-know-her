"use client";

// A player's card: their photo with what they've won, and their figures on the back. Drag it sideways to
// tilt it, tap it to turn it over.

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import TallPhoto from "./TallPhoto";
import { wobble } from "./wobble";
import css from "./card.module.css";

const lean = (card: HTMLElement | null, x: number, y: number) => {
  const s = card?.style;
  s?.setProperty("--ry", `${x * 32}deg`);
  s?.setProperty("--rx", `${-y * 22}deg`);
  s?.setProperty("--gx", `${50 + x * 60}%`);
  s?.setProperty("--gy", `${50 + y * 60}%`);
};

export default function PlayerCard({
  name,
  photoOf = name,
  avatarUrl,
  line,
  corner,
  back,
}: {
  name: string;
  /** Whose letters and framing to use, when that isn't quite what's written. */
  photoOf?: string;
  avatarUrl?: string | null;
  /** Under the name. */
  line?: ReactNode;
  /** What's in the bottom right. */
  corner?: ReactNode;
  /** What's on the other side. Without it, the card can't be turned over. */
  back?: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [over, setOver] = useState(false);

  const still = useRef<() => void>(undefined);
  const turns = back !== undefined;

  useEffect(() => {
    const el = card.current;
    if (!turns || !el) return;
    still.current = wobble(el, (x) => lean(el, x * 0.7, 0));
    return () => still.current?.();
  }, [turns, name]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = from.current;
    if (!f) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > 7) f.moved = true;
    if (!f.moved) return;
    e.currentTarget.dataset.held = "";
    const part = (v: number) => Math.max(-1, Math.min(1, v));
    lean(card.current, part((e.clientX - f.x) / box.width), part((e.clientY - f.y) / box.height));
  };
  const letGo = (e: PointerEvent<HTMLDivElement>, tapped: boolean) => {
    const f = from.current;
    from.current = null;
    delete e.currentTarget.dataset.held;
    lean(card.current, 0, 0);
    if (f && tapped && !f.moved) setOver((v) => !v);
  };
  // A word too long for the card is written smaller, so it's never broken in two.
  const letters = Math.max(...name.split(/[\s-]+/).map((w) => w.length));
  const long = letters > 10 ? { fontSize: `calc(${(330 / letters).toFixed(1)} * var(--u))` } : undefined;

  return (
    <div className={css.box}>
      <div className={css.space}>
        <div
          ref={card}
          className={css.card}
          data-over={over || undefined}
          {...(turns && {
            role: "button",
            tabIndex: 0,
            "aria-pressed": over,
            "aria-label": "The card. Press to turn it over",
            onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
              still.current?.();
              from.current = { x: e.clientX, y: e.clientY, moved: false };
              e.currentTarget.setPointerCapture(e.pointerId);
            },
            onPointerMove: move,
            onPointerUp: (e: PointerEvent<HTMLDivElement>) => letGo(e, true),
            onPointerCancel: (e: PointerEvent<HTMLDivElement>) => letGo(e, false),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              still.current?.();
              setOver((v) => !v);
            },
          })}
        >
          <div className={css.front} aria-hidden={over}>
            <span className={css.photo}>
              <TallPhoto name={photoOf} avatarUrl={avatarUrl} size={330} eager />
            </span>
            <i className={css.foil} />
            <i className={css.gleam} />
            <div className={css.words}>
              <b style={long}>{name}</b>
              <div>
                <span>{line}</span>
                {corner}
              </div>
            </div>
          </div>
          {turns && (
            <div className={css.back} aria-hidden={!over}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a fixed little file */}
              <img src="/icons/icon-192.png" alt="" draggable={false} />
              <b style={long}>{name}</b>
              {back}
              <i className={css.gleam} />
            </div>
          )}
        </div>
        <i className={css.shadow} />
      </div>
    </div>
  );
}
