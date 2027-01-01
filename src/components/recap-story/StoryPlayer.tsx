"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { X } from "@/components/icons";
import { useIsMounted } from "@/lib/use-hydration";
import StoryStage from "./StoryStage";
import styles from "./story.module.css";

export type Slide = {
  id: string;
  /** Time on screen; null waits for the viewer. */
  ms: number | null;
  /** A question first, for this long, and then its answer. A tap shows the answer early. */
  asks?: number;
  /** Has its own buttons: nothing to tap past, and no title or pause. */
  bare?: boolean;
  /** Fetched ahead of time. */
  photo?: string | null | (string | null)[];
  node: ReactNode;
};

/** A press longer than this is a hold (pause), not a tap. */
const HOLD_MS = 350;

/** Further than this across is a swipe. */
const SWIPE_PX = 45;

type Nav = {
  next: () => void;
  close: () => void;
  /** Straight to a slide, its answer already showing. */
  go: (id: string) => void;
  /** The answer's showing. */
  told: boolean;
  /** It was already showing when the slide opened, so nothing makes an entrance. */
  straight: boolean;
};
const StoryNav = createContext<Nav>({ next: () => {}, close: () => {}, go: () => {}, told: true, straight: true });
/** For a slide with its own buttons: move on, jump about, or leave the story. */
export const useStoryNav = () => useContext(StoryNav);

/**
 * A tap-through story covering the whole screen. Tap right/left to move, hold
 * to pause; it moves on by itself unless the device asks for reduced motion.
 */
export default function StoryPlayer({
  title,
  label,
  slides,
  startAt,
  onClose: close,
}: {
  title: string;
  /** What a screen reader calls it. */
  label: string;
  slides: Slide[];
  /** Opens on this one, its answer showing. */
  startAt?: string;
  onClose: () => void;
}) {
  // The server can't know this setting, so the first draw has to match without it.
  const mounted = useIsMounted();
  const reduceMotion = !!useReducedMotion() && mounted;

  // Tracked by id: a slide can slot in later, once we know who's watching.
  const [at, setAt] = useState(() => ({ id: startAt ?? slides[0].id, told: !!startAt, straight: !!startAt }));
  const index = Math.max(0, slides.findIndex((s) => s.id === at.id));
  const slide = slides[index];
  const told = at.told || !slide.asks || reduceMotion;
  const straight = at.straight || reduceMotion;
  const nextId = slides[index + 1]?.id;
  const previousId = slides[index - 1]?.id;

  for (const s of slides.slice(index + 1, index + 3)) {
    for (const photo of [s.photo].flat()) if (photo) preload(photo, { as: "image" });
  }

  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const pressedAt = useRef(0);
  const pressedX = useRef(0);
  const stopped = paused || held;
  const timed = slide.ms !== null && !reduceMotion;

  // ---- Auto-advance -------------------------------------------------------
  // The progress bar is moved directly, so the story doesn't re-render at 60fps.
  const bar = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  useEffect(() => {
    elapsed.current = at.told ? (slide.asks ?? 0) : 0;
  }, [slide.id, slide.asks, at.told]);
  useEffect(() => {
    if (!timed || stopped || slide.ms === null) return;
    const { ms, asks } = slide;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // Capped, so coming back to the app doesn't skip a slide.
      elapsed.current += Math.min(100, Math.max(0, now - last));
      last = now;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, elapsed.current / ms)})`;
      if (asks && !told && elapsed.current >= asks) setAt((a) => ({ ...a, told: true }));
      else if (elapsed.current >= ms && nextId) setAt({ id: nextId, told: false, straight: false });
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [timed, stopped, slide, told, nextId]);

  // ---- Moving about -------------------------------------------------------
  const root = useRef<HTMLDivElement>(null);
  // The button just used may be gone (no Next on the last slide): keep the
  // keyboard inside the story.
  useEffect(() => {
    const el = root.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, [slide.id]);
  const goNext = useCallback(() => {
    if (!told) setAt((a) => ({ ...a, told: true }));
    else if (nextId) setAt({ id: nextId, told: false, straight: false });
  }, [told, nextId]);
  const goBack = () => previousId && setAt({ id: previousId, told: true, straight: true });
  const first = slides[0].id;
  const nav = useMemo(
    (): Nav => ({ next: goNext, close, go: (id) => setAt({ id, told: id !== first, straight: id !== first }), told, straight }),
    [goNext, close, first, told, straight],
  );

  const tapZone = (go: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      pressedAt.current = performance.now();
      pressedX.current = e.clientX;
      setHeld(true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      setHeld(false);
      const across = e.clientX - pressedX.current;
      if (Math.abs(across) < SWIPE_PX) return;
      // Not a tap as well.
      pressedAt.current = -Infinity;
      if (across < 0) goNext();
      else goBack();
    },
    onPointerLeave: () => setHeld(false),
    onPointerCancel: () => setHeld(false),
    // A long press would otherwise open the phone's own menu.
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent) => {
      const byPointer = e.detail > 0;
      if (byPointer && performance.now() - pressedAt.current > HOLD_MS) return;
      go();
    },
  });

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return close();
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    // Off the tap zone, whose focus ring would frame the photo.
    root.current?.focus({ preventScroll: true });
    if (e.key === "ArrowRight") goNext();
    else goBack();
  };

  return (
    <StoryStage ref={root} label={label} onKeyDown={onKeyDown}>
      <StoryNav value={nav}>
        <div className={styles.progress} aria-hidden="true">
          {slides.map((s, i) => {
            const state = i < index ? "done" : i === index ? "now" : "todo";
            return (
              <i key={`${s.id}-${state}`}>
                <span
                  ref={state === "now" ? bar : undefined}
                  style={{ transform: `scaleX(${state === "done" || (state === "now" && !timed) ? 1 : 0})` }}
                />
              </i>
            );
          })}
        </div>
        <div className={styles.topBar}>
          <span>{!slide.bare && title}</span>
          <div>
            {timed && !slide.bare && (
              <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}>
                <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path d={paused ? "M5 2.5v15L17.5 10z" : "M4 3h4v14H4zM12 3h4v14h-4z"} />
                </svg>
              </button>
            )}
            <button type="button" onClick={close} aria-label="Close story">
              <X size={24} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div aria-live="polite">
          <article key={slide.id} className={`${styles.slide} ${stopped ? styles.held : ""}`}>
            {slide.node}
          </article>
        </div>

        {previousId && !slide.bare && (
          <button type="button" className={`${styles.tap} ${styles.tapBack}`} aria-label="Previous" {...tapZone(goBack)} />
        )}
        {nextId && !slide.bare && (
          <button type="button" className={`${styles.tap} ${styles.tapNext}`} aria-label="Next" {...tapZone(goNext)} />
        )}
      </StoryNav>
    </StoryStage>
  );
}
