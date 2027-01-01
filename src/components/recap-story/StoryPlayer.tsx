"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { Pause, Play, X } from "@/components/icons";
import { useIsMounted } from "@/lib/use-hydration";
import StoryStage from "./StoryStage";
import styles from "./story.module.css";

export type Slide = {
  id: string;
  /** Time on screen; null waits for the viewer. */
  ms: number | null;
  /** Its full-screen photo, fetched ahead of time. */
  photo?: string | null;
  node: ReactNode;
};

/** A press longer than this is a hold (pause), not a tap. */
const HOLD_MS = 350;

const StoryNav = createContext<{ next: () => void; close: () => void }>({ next: () => {}, close: () => {} });
/** For a slide with its own buttons: move on, or leave the story. */
export const useStoryNav = () => useContext(StoryNav);

/**
 * A tap-through story covering the whole screen. Tap right/left to move, hold
 * to pause; it moves on by itself unless the device asks for reduced motion.
 */
export default function StoryPlayer({
  title,
  label,
  slides,
  onClose: close,
}: {
  title: string;
  /** What a screen reader calls it. */
  label: string;
  slides: Slide[];
  onClose: () => void;
}) {
  // The server can't know this setting, so the first draw has to match without it.
  const mounted = useIsMounted();
  const reduceMotion = useReducedMotion() && mounted;

  // Tracked by id: a slide can slot in later, once we know who's watching.
  const [slideId, setSlideId] = useState(slides[0].id);
  const index = Math.max(0, slides.findIndex((s) => s.id === slideId));
  const slide = slides[index];
  const nextId = slides[index + 1]?.id;
  const previousId = slides[index - 1]?.id;

  for (const s of slides.slice(index + 1, index + 3)) {
    if (s.photo) preload(s.photo, { as: "image" });
  }

  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const pressedAt = useRef(0);
  const stopped = paused || held;
  const timed = slide.ms !== null && !reduceMotion;

  // ---- Auto-advance -------------------------------------------------------
  // The progress bar is moved directly, so the story doesn't re-render at 60fps.
  const bar = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  useEffect(() => {
    elapsed.current = 0;
  }, [slide.id]);
  useEffect(() => {
    if (!timed || stopped || slide.ms === null) return;
    const ms = slide.ms;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // Capped, so coming back to the app doesn't skip a slide.
      elapsed.current += Math.min(100, Math.max(0, now - last));
      last = now;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, elapsed.current / ms)})`;
      if (elapsed.current >= ms && nextId) setSlideId(nextId);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [timed, stopped, slide.id, slide.ms, nextId]);

  // ---- Moving about -------------------------------------------------------
  const root = useRef<HTMLDivElement>(null);
  // The button just used may be gone (no Next on the last slide): keep the
  // keyboard inside the story.
  useEffect(() => {
    const el = root.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, [slide.id]);
  const goNext = () => nextId && setSlideId(nextId);
  const goBack = () => previousId && setSlideId(previousId);
  const nav = useMemo(() => ({ next: () => nextId && setSlideId(nextId), close }), [nextId, close]);

  const tapZone = (go: () => void) => ({
    onPointerDown: () => {
      pressedAt.current = performance.now();
      setHeld(true);
    },
    onPointerUp: () => setHeld(false),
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
          <span>{title}</span>
          <div>
            {timed && (
              <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}>
                {paused ? <Play size={20} aria-hidden="true" /> : <Pause size={20} aria-hidden="true" />}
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

        {previousId && (
          <button type="button" className={`${styles.tap} ${styles.tapBack}`} aria-label="Previous" {...tapZone(goBack)} />
        )}
        {nextId && (
          <button type="button" className={`${styles.tap} ${styles.tapNext}`} aria-label="Next" {...tapZone(goNext)} />
        )}
      </StoryNav>
    </StoryStage>
  );
}
