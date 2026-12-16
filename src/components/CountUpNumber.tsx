"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { COUNT_UP_MS, countFrame, easeOutCubic, parseCountable } from "@/lib/count-up";

type Props = {
  /** The final text, already formatted by the page (formatMoney, String(n), …). */
  text: string;
  /** Length of the count-up in ms. Defaults to the shared COUNT_UP_MS. */
  duration?: number;
};

/**
 * Counts the number inside `text` up from zero on first view (AN3).
 *
 * - Animates once: when it first mounts on screen (or as soon as it scrolls
 *   into view, for figures below the fold). Later re-renders or new text
 *   show the new value straight away, so an unrelated update never replays it.
 * - Server-rendered and first paint show the final text, so the HTML stays
 *   correct with no JavaScript and no flash of "0" on pages that are already
 *   showing their numbers.
 * - Respects prefers-reduced-motion: the final text, no animation.
 * - Text without exactly one number is shown as it is (see parseCountable).
 */
export default function CountUpNumber({ text, duration = COUNT_UP_MS }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  // The text on first mount. The count-up is decided once, from that text;
  // a later change to `text` just shows the new value (see below).
  const initialText = useRef(text);
  // null = show the real text. A number = the animation is running.
  const [magnitude, setMagnitude] = useState<number | null>(null);

  useLayoutEffect(() => {
    const parsed = parseCountable(initialText.current);
    const el = ref.current;
    if (!el || !parsed || parsed.target === 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    // Not rendered (display: none, a hidden breakpoint): skip, show the value.
    if (el.getClientRects().length === 0) return;

    let frame = 0;
    let observer: IntersectionObserver | undefined;

    const run = () => {
      const begin = performance.now();
      const step = (now: number) => {
        const t = (now - begin) / duration;
        if (t >= 1) {
          setMagnitude(null);
          return;
        }
        setMagnitude(parsed.target * easeOutCubic(t));
        frame = requestAnimationFrame(step);
      };
      setMagnitude(0);
      frame = requestAnimationFrame(step);
    };

    // Hold at zero until it is actually on screen, so a below-the-fold figure
    // doesn't sit at its final value and then jump back to zero.
    setMagnitude(0);
    const r = el.getBoundingClientRect();
    const inView = r.bottom > 0 && r.top < window.innerHeight;
    if (inView || typeof IntersectionObserver === "undefined") {
      run();
    } else {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          observer?.disconnect();
          run();
        },
        { threshold: 0.2 },
      );
      observer.observe(el);
    }

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [duration]);

  if (magnitude === null) {
    return <span ref={ref}>{text}</span>;
  }

  const parsed = parseCountable(text);
  if (!parsed) {
    return <span ref={ref}>{text}</span>;
  }

  // While counting, the visible frame is hidden from assistive tech and the
  // final text is announced once instead, so a screen reader never reads a
  // half-counted number.
  return (
    <span ref={ref}>
      <span aria-hidden="true">{countFrame(parsed, magnitude)}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
