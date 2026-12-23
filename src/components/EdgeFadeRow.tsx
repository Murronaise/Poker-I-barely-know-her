"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { animate } from "framer-motion";

// Centred in the very first picture of the page, before any code runs. Newer
// browsers only; the rest are centred a moment later, once it does.
const START_CENTRED = "[&_[aria-current=page]]:[scroll-initial-target:nearest] [&_[aria-current=page]]:snap-center";

/**
 * A row of links to pick from that slides sideways (tabs, pills). The one you
 * pick slides to the middle, or as near as the ends allow, so the ones either
 * side are always in reach. It starts moving on the tap, without waiting for
 * the page.
 *
 * Each end fades while there's more that way. A row that fits, or wraps on a
 * computer, gets no fade and never moves.
 */
export default function EdgeFadeRow({
  className,
  current,
  children,
}: {
  className: string;
  /** Which one's picked. Its link must have aria-current="page". */
  current: string;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLDivElement>(null);
  const after = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const stop = useRef(() => {});

  // Straight to the DOM rather than through state, so sliding never re-renders the row.
  const fade = useCallback(() => {
    const el = row.current;
    if (!el || !before.current || !after.current) return;
    const left = el.scrollWidth - el.clientWidth;
    before.current.style.opacity = left > 4 && el.scrollLeft > 4 ? "1" : "0";
    after.current.style.opacity = left > 4 && el.scrollLeft < left - 4 ? "1" : "0";
  }, []);

  // Not the browser's own smooth scrolling: that can take over half a second,
  // and a quick second tap would land on a pill that's still moving.
  const toMiddle = useCallback((link: HTMLElement, slide: boolean) => {
    const el = row.current!;
    const r = el.getBoundingClientRect();
    const l = link.getBoundingClientRect();
    const left = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, el.scrollLeft + (l.left + l.width / 2) - (r.left + r.width / 2)));
    stop.current();
    if (!slide || window.matchMedia("(prefers-reduced-motion: reduce)").matches) el.scrollLeft = left;
    else stop.current = animate(el.scrollLeft, left, { duration: 0.26, ease: [0.22, 0.8, 0.3, 1], onUpdate: (x) => (el.scrollLeft = x) }).stop;
  }, []);

  // There already when the page appears; after that it slides.
  useLayoutEffect(() => {
    const link = row.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (link) toMiddle(link, placed.current);
    placed.current = true;
    fade();
  }, [current, fade, toMiddle]);

  useEffect(() => {
    window.addEventListener("resize", fade);
    return () => {
      window.removeEventListener("resize", fade);
      stop.current();
    };
  }, [fade]);

  const onTap = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a");
    if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey) toMiddle(link, true);
  };

  const edge = "pointer-events-none absolute inset-y-0 w-10 from-[#0E1117] via-[#0E1117]/70 to-transparent transition-opacity duration-200";
  return (
    <div className="relative">
      <div ref={row} onScroll={fade} onClickCapture={onTap} onTouchMove={() => stop.current()} onWheel={() => stop.current()} className={`${className} ${START_CENTRED}`}>
        {children}
      </div>
      <div ref={before} aria-hidden style={{ opacity: 0 }} className={`${edge} left-0 bg-gradient-to-r`} />
      <div ref={after} aria-hidden style={{ opacity: 0 }} className={`${edge} right-0 bg-gradient-to-l`} />
    </div>
  );
}
