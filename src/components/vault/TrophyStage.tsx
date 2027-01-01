"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { turntable } from "./turntable";
import css from "./stage.module.css";

/** Which turning pictures go with a still one: the boards' own start with b_. */
const turning = (src: string) => src.replace(/^\/vault\/(?:trophies\/big-|(boards)\/big\/)(.+)\.webp$/, (_, board, name) => (board ? `b_${name}` : name));

/** One of our objects on the lit stand. It goes round once, then a finger turns it. `src` is from public/vault/trophies/big-* or public/vault/boards/big. */
export default function TrophyStage({ src, tall = false, children }: { src: string; /** The whole case, for the top of a page. */ tall?: boolean; children?: ReactNode }) {
  const stand = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState<string | null>(null);

  useEffect(() => {
    // Nearly a megabyte each, so not for somebody saving their data.
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return turntable(canvas.current!, stand.current!, turning(src), calm, () => setReady(src));
  }, [src]);

  return (
    <div className={css.box}>
      <div ref={stand} className={css.stage} data-tall={tall || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn to its own size */}
        <img key={src} src={src} alt="" draggable={false} />
        <canvas key={`${src} turning`} ref={canvas} aria-hidden="true" data-on={ready === src || undefined} />
        {children}
      </div>
    </div>
  );
}
