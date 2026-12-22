"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { Pause, Play, X } from "lucide-react";
import { toast } from "sonner";
import { useMyIdentity } from "@/lib/my-identity";
import { usePreviousPath } from "@/lib/nav-history";
import type { RecapStory } from "@/lib/recap-story";
import { shareImage } from "@/lib/share-image";
import { useIsMounted } from "@/lib/use-hydration";
import { AwardSlide, CoverSlide, MoneySlide, PodiumSlide, YourYearSlide, photoSrc, type Photos } from "./slides";
import styles from "./story.module.css";

type Slide = {
  id: string;
  /** Time on screen; null waits for the viewer. */
  ms: number | null;
  /** Whose full-screen photo it needs, fetched ahead of time. */
  photoOf?: string;
  node: ReactNode;
};

/** A press longer than this is a hold (pause), not a tap. */
const HOLD_MS = 350;

/**
 * The year in poker as a tap-through story, covering the whole screen.
 * Tap right/left to move, hold to pause; it moves on by itself unless the
 * device asks for reduced motion.
 */
export default function RecapStoryPlayer({ story, photos }: { story: RecapStory; photos: Photos }) {
  const router = useRouter();
  const previous = usePreviousPath();
  // The server can't know this setting, so the first draw has to match without it.
  const mounted = useIsMounted();
  const reduceMotion = useReducedMotion() && mounted;
  const me = useMyIdentity()?.playerName?.trim().toLowerCase();
  const myYear = me ? story.players.find((p) => p.name.toLowerCase() === me) : undefined;

  const slides: Slide[] = [
    { id: "cover", ms: 6000, node: <CoverSlide story={story} photos={photos} /> },
    { id: "money", ms: 7000, node: <MoneySlide story={story} /> },
    ...story.awards.map((a) => ({
      id: a.id,
      ms: 7600,
      photoOf: a.player,
      node: <AwardSlide award={a} photos={photos} />,
    })),
    ...(myYear
      ? [{
          id: "you",
          ms: 8000,
          photoOf: myYear.name,
          node: <YourYearSlide player={myYear} of={story.players.length} photos={photos} />,
        }]
      : []),
    {
      id: "podium",
      ms: null,
      node: (
        <PodiumSlide story={story} photos={photos}>
          <SharePodium year={story.year} />
          <Link href={`/recap/${story.year}`} className={`${styles.cta} ${styles.ctaAlt}`}>
            See the full recap
          </Link>
        </PodiumSlide>
      ),
    },
  ];

  // Tracked by id: "you" slots in once we know who's watching.
  const [slideId, setSlideId] = useState("cover");
  const index = Math.max(0, slides.findIndex((s) => s.id === slideId));
  const slide = slides[index];
  const nextId = slides[index + 1]?.id;
  const previousId = slides[index - 1]?.id;

  for (const s of slides.slice(index + 1, index + 3)) {
    const src = s.photoOf && photoSrc(photos, s.photoOf, 828);
    if (src) preload(src, { as: "image" });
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
  const close = () => {
    if (previous !== null) router.back();
    else router.push(`/recap/${story.year}`);
  };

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

  // ---- Take over the screen -----------------------------------------------
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // The nav, tab bar and footer are covered: keep the keyboard and screen
    // readers out of them too. Toasts stay live.
    const covered: HTMLElement[] = [];
    for (let node: HTMLElement = el; node !== document.body && node.parentElement; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node || !(sibling instanceof HTMLElement) || sibling.inert) continue;
        if (sibling.matches("script, style, section[aria-label^='Notifications']")) continue;
        sibling.inert = true;
        covered.push(sibling);
      }
    }
    return () => {
      document.body.style.overflow = overflow;
      for (const c of covered) c.inert = false;
    };
  }, []);

  return (
    <div
      ref={root}
      className={styles.stage}
      role="dialog"
      aria-modal="true"
      aria-label={`${story.year} in Poker, the story`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className={styles.screen}>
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
          <span>{story.year} in Poker</span>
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
      </div>
    </div>
  );
}

function SharePodium({ year }: { year: number }) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    const outcome = await shareImage({
      imageUrl: `/api/share/podium/${year}`,
      fileName: `poker-podium-${year}.png`,
      title: `${year} in Poker`,
      url: `${window.location.origin}/recap/${year}/story`,
    });
    setBusy(false);
    if (outcome === "downloaded") toast.success("Podium picture downloaded.");
    if (outcome === "link-copied") toast.success("Couldn't make the picture. Link copied instead.");
    if (outcome === "failed") toast.error("Couldn't share the podium. Try again.");
  };
  return (
    <button type="button" className={`${styles.cta} ${styles.ctaMain}`} onClick={share} aria-disabled={busy}>
      {busy ? "Preparing…" : "Share the podium"}
    </button>
  );
}
