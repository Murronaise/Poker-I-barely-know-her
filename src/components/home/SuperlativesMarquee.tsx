"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import Sparkline from "@/components/Sparkline";
import type { MetricCard } from "./lifetime-stats";

type Props = {
  metrics: MetricCard[];
  loaded: boolean;
  avatarMap: Record<string, string>;
};

export default function SuperlativesMarquee({ metrics, loaded, avatarMap }: Props) {
  const router = useRouter();

  // Coarse-pointer detection so we can swap the desktop CSS-marquee for a
  // native horizontal scroller on phones / tablets. Native scroll lets users
  // pan with the same gesture they already use everywhere else (no fight with
  // vertical page scroll) and gives us inertia for free.
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setIsCoarsePointer(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // `prefers-reduced-motion`: this marquee isn't Framer-driven (it's a manual
  // rAF loop moving a transform/scrollLeft directly), so the app-wide
  // `MotionConfig reducedMotion="user"` in MotionProvider.tsx doesn't touch
  // it. When the user has reduced motion on, we skip starting the continuous
  // auto-scroll loop below — the row stays put until the user drags it or
  // uses the arrow keys, both of which remain fully functional.
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const marqueeScrollerRef = useRef<HTMLDivElement>(null);
  const marqueeRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const posRef = useRef(0);
  const halfWidthRef = useRef(0);
  const isPausedRef = useRef(false);
  // Separate from isPausedRef (hover/touch) so an off-screen pause can never
  // be clobbered by, say, a touch-resume timer firing after the row has
  // scrolled out of view — the tick loop just ANDs both together.
  const isOffscreenRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startPos: number;
    lastX: number;
    velocity: number;
    moved: boolean;
  } | null>(null);


  // Continuous auto-scroll driven by RAF. On desktop/fine-pointer we shift the
  // inner row with a CSS transform (so click-and-drag can swap in mid-stream).
  // On coarse-pointer (touch) we drive the *native* scroller's scrollLeft —
  // that way a finger swipe pans the same scroller and the row keeps creeping
  // even after the user lets go. The duplicated content list lets us subtract
  // halfWidth at the wrap point so the loop is seamless in both modes.
  useEffect(() => {
    const scroller = marqueeScrollerRef.current;
    const inner = marqueeRef.current;
    if (!scroller || !inner) return;

    const measure = () => {
      halfWidthRef.current = inner.scrollWidth / 2;
    };

    const tick = () => {
      if (!dragRef.current?.active && !isPausedRef.current && !isOffscreenRef.current && halfWidthRef.current > 0) {
        if (isCoarsePointer) {
          // Skip the increment if the user is mid-touch — `isPausedRef` flips
          // on touchstart below — but always reset the wrap so jumping past
          // halfWidth via inertia still loops cleanly.
          scroller.scrollLeft += 0.55;
          if (scroller.scrollLeft >= halfWidthRef.current) {
            scroller.scrollLeft -= halfWidthRef.current;
          }
        } else {
          posRef.current -= 0.55;
          if (Math.abs(posRef.current) >= halfWidthRef.current) {
            posRef.current += halfWidthRef.current;
          }
          inner.style.transform = `translateX(${posRef.current}px)`;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    const measureTimer = setTimeout(() => {
      // Always measure — halfWidthRef still backs the keyboard Home/End and
      // drag wrap-around math even when the auto-scroll loop itself is off.
      measure();
    }, 120);

    // Give the user a moment to actually see the first card before the row
    // starts creeping — starting immediately drifted the scroll position
    // just enough (a few hundred ms in) to clip the first card's title
    // against the viewport edge on a fresh page load.
    const startTimer = setTimeout(() => {
      if (!prefersReducedMotion) {
        rafRef.current = requestAnimationFrame(tick);
      }
    }, 2500);

    return () => {
      clearTimeout(measureTimer);
      clearTimeout(startTimer);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // `loaded` is a dep so the width re-measures once the marquee mounts with
    // real metric cards — on a cold load the row is skeleton-only at first
    // mount, so measuring then would capture a stale (zero) width.
  }, [isCoarsePointer, loaded, prefersReducedMotion]);

  // Touch interaction on mobile: pause auto-scroll while the user is panning
  // with their finger and for a short grace period afterwards (so the marquee
  // doesn't fight inertial scroll).
  useEffect(() => {
    if (!isCoarsePointer) return;
    const scroller = marqueeScrollerRef.current;
    if (!scroller) return;

    let resumeTimer: ReturnType<typeof setTimeout> | null = null;
    const pause = () => {
      isPausedRef.current = true;
      if (resumeTimer) clearTimeout(resumeTimer);
    };
    const resumeSoon = () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => { isPausedRef.current = false; }, 1500);
    };

    scroller.addEventListener("touchstart", pause, { passive: true });
    scroller.addEventListener("touchend", resumeSoon, { passive: true });
    scroller.addEventListener("touchcancel", resumeSoon, { passive: true });

    return () => {
      scroller.removeEventListener("touchstart", pause);
      scroller.removeEventListener("touchend", resumeSoon);
      scroller.removeEventListener("touchcancel", resumeSoon);
      if (resumeTimer) clearTimeout(resumeTimer);
    };
  }, [isCoarsePointer, loaded]);

  // Stop the RAF loop entirely while the row is scrolled out of view — it
  // was previously running forever regardless of visibility, burning a tick
  // of main-thread work every frame for an animation nobody could see.
  useEffect(() => {
    const scroller = marqueeScrollerRef.current;
    if (!scroller || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isOffscreenRef.current = !entry.isIntersecting;
      },
      { threshold: 0 },
    );
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  const handleMarqueePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isCoarsePointer) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startPos: posRef.current,
      lastX: e.clientX,
      velocity: 0,
      moved: false,
    };
  };

  const handleMarqueePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d?.active || !marqueeRef.current) return;
    const delta = e.clientX - d.startX;
    if (Math.abs(delta) > 4) d.moved = true;
    d.velocity = e.clientX - d.lastX;
    d.lastX = e.clientX;
    posRef.current = d.startPos + delta;
    if (halfWidthRef.current > 0) {
      while (posRef.current > 0) posRef.current -= halfWidthRef.current;
      while (Math.abs(posRef.current) >= halfWidthRef.current) posRef.current += halfWidthRef.current;
    }
    marqueeRef.current.style.transform = `translateX(${posRef.current}px)`;
  };

  const handleMarqueePointerUp = () => {
    const d = dragRef.current;
    if (!d?.active) return;
    d.active = false;
    let v = d.velocity * 0.5;
    const coast = () => {
      v *= 0.93;
      if (Math.abs(v) < 0.15) {
        // Keep `dragRef` set briefly so the click handler on the underlying
        // card can detect "this was a drag, swallow the click".
        setTimeout(() => {
          if (dragRef.current && !dragRef.current.active) dragRef.current = null;
        }, 120);
        return;
      }
      posRef.current += v;
      if (halfWidthRef.current > 0) {
        while (posRef.current > 0) posRef.current -= halfWidthRef.current;
        while (Math.abs(posRef.current) >= halfWidthRef.current) posRef.current += halfWidthRef.current;
      }
      if (marqueeRef.current) {
        marqueeRef.current.style.transform = `translateX(${posRef.current}px)`;
      }
      requestAnimationFrame(coast);
    };
    requestAnimationFrame(coast);
  };

  // Keyboard nav for the marquee row: ← / → scrolls one card at a time on
  // touch (where the row is a native scroller); on desktop, nudge the JS pos.
  const handleMarqueeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    if (isCoarsePointer) {
      const el = marqueeScrollerRef.current;
      if (!el) return;
      const card = el.querySelector<HTMLElement>("[data-marquee-card]");
      const step = (card?.offsetWidth ?? 320) + 20;
      if (e.key === "ArrowLeft") el.scrollBy({ left: -step, behavior: "smooth" });
      else if (e.key === "ArrowRight") el.scrollBy({ left: step, behavior: "smooth" });
      else if (e.key === "Home") el.scrollTo({ left: 0, behavior: "smooth" });
      else el.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
    } else if (marqueeRef.current) {
      const step = 360;
      posRef.current += e.key === "ArrowLeft" ? step : e.key === "ArrowRight" ? -step : 0;
      if (e.key === "Home") posRef.current = 0;
      if (halfWidthRef.current > 0) {
        while (posRef.current > 0) posRef.current -= halfWidthRef.current;
        while (Math.abs(posRef.current) >= halfWidthRef.current) posRef.current += halfWidthRef.current;
      }
      marqueeRef.current.style.transform = `translateX(${posRef.current}px)`;
    }
  };

  // Marquee with metric superlatives.
  // - Desktop / fine-pointer: JS auto-scroll with click-and-drag support.
  //   Pauses on hover/focus, resumes on leave. Drag distance > 4px swallows
  //   the next click so dragging doesn't accidentally navigate.
  // - Touch / coarse-pointer: native horizontal scroller, no JS pointer
  //   capture, so it never fights vertical page scroll.
  // - Either way the row is a focusable region that responds to arrows/Home/End.
  return (
        <div className="relative shrink-0">
          <div
            ref={marqueeScrollerRef}
            role="region"
            aria-label="Player superlatives — drag to scroll, or use left and right arrow keys"
            tabIndex={0}
            onKeyDown={handleMarqueeKeyDown}
            onMouseEnter={() => { isPausedRef.current = true; }}
            onMouseLeave={() => { isPausedRef.current = false; }}
            className={`dashboard-marquee-mask py-4 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/50 rounded-xl ${
              isCoarsePointer
                ? "overflow-x-auto overflow-y-hidden [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                : "overflow-hidden cursor-grab active:cursor-grabbing"
            }`}
          >
            <div
              ref={marqueeRef}
              className={`flex gap-5 w-max ${isCoarsePointer ? "px-4 md:px-6" : ""}`}
              style={{ willChange: "transform" }}
              onPointerDown={handleMarqueePointerDown}
              onPointerMove={handleMarqueePointerMove}
              onPointerUp={handleMarqueePointerUp}
              onPointerCancel={handleMarqueePointerUp}
            >
              {/* Always render the doubled list so the auto-scroll wrap point
                  (subtract halfWidth) lands on a duplicate and the loop is
                  visually seamless on both desktop transform and mobile
                  scrollLeft. Snap-mandatory was dropped above so it doesn't
                  yank the row back to a card edge while auto-scroll is creeping. */}
              {!loaded
                ? [0, 1, 2, 3].map((i) => (
                    <Skeleton
                      key={`marquee-skeleton-${i}`}
                      className="w-[320px] sm:w-[340px] md:w-[400px] shrink-0 h-[188px] rounded-2xl border border-white/10"
                    />
                  ))
                : [...metrics, ...metrics].map((metric, idx) => {
                // The second copy exists only so the scroll loop wraps
                // seamlessly. Hide it from screen readers (otherwise every
                // award is announced twice) and from the tab order, but leave
                // it clickable and in the DOM so halfWidth/scroll physics are
                // unchanged.
                const isLoopDuplicate = idx >= metrics.length;
                return (
                <div
                  key={`${metric.id}-${idx}`}
                  data-marquee-card
                  role="button"
                  tabIndex={isLoopDuplicate ? -1 : 0}
                  aria-hidden={isLoopDuplicate ? true : undefined}
                  aria-label={`${metric.title} — leader ${metric.player} (${metric.value}). Open ${metric.title} leaderboard.`}
                  onClick={() => {
                    // If the user just dragged the row, swallow the click so
                    // navigation doesn't fire on the release.
                    if (dragRef.current?.moved) return;
                    router.push(`/leaderboards?category=${metric.categorySlug}`);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      router.push(`/leaderboards?category=${metric.categorySlug}`);
                    }
                  }}
                  className="w-[320px] sm:w-[340px] md:w-[400px] shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 rounded-2xl"
                >
                  <div
                    className="bg-gradient-to-br from-white/10 to-white/5 backdrop-blur-2xl border border-white/15 hover:border-white/30 hover:-translate-y-0.5 transition-all duration-300 rounded-2xl p-4 flex flex-col h-full group select-none relative overflow-hidden"
                    style={{
                      boxShadow: "0 4px 20px rgba(0,0,0,0.2)",
                    }}
                  >
                    {/* Per-metric corner glow */}
                    <div
                      className="absolute top-0 right-0 w-40 h-40 rounded-full blur-3xl pointer-events-none opacity-50 group-hover:opacity-100 transition-opacity duration-500"
                      style={{ background: `rgba(${metric.themeRgb},0.15)` }}
                    ></div>
  
                    {/* Title row */}
                    <div className="relative z-10 flex items-center justify-between mb-1">
                      <span className="text-white/90 font-black tracking-widest text-sm md:text-base uppercase">
                        {metric.title}
                      </span>
                      <div
                        className="p-1.5 rounded-lg transition-colors"
                        style={{ backgroundColor: `rgba(${metric.themeRgb},0.1)` }}
                      >
                        <metric.icon className={metric.themeColor} size={16} />
                      </div>
                    </div>
                    <p className="text-xs md:text-sm text-white/50 font-medium relative z-10">
                      {metric.subtext}
                    </p>
  
                    {/* Hero: avatar + name + value */}
                    <div className="flex items-center gap-3 mt-3 relative z-10">
                      <Link
                        href={`/profile/${encodeURIComponent(metric.player.toLowerCase().replace(/ /g, "-"))}`}
                        // Stop pointer events from reaching the marquee row (which
                        // otherwise calls setPointerCapture and steals the click)
                        // so tapping the avatar always navigates to the profile.
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        tabIndex={isLoopDuplicate ? -1 : undefined}
                        aria-label={`Open ${metric.player}'s profile`}
                        className="relative z-20 shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
                      >
                        <PlayerAvatar
                          name={metric.player}
                          avatarUrl={avatarMap[metric.player]}
                          size={60}
                          className="rounded-full border-2 transition-colors pointer-events-none"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        {/* line-clamp-2 so "Alexander Smith"-length names get a
                            second line instead of vanishing mid-word. */}
                        <p className="text-base font-bold tracking-tight text-white/80 group-hover:text-white transition-colors line-clamp-2 leading-tight break-words">
                          {metric.player}
                        </p>
                        <p className={`text-xl md:text-2xl font-black drop-shadow-md ${metric.valColor} tabular-nums mt-0.5`}>
                          {metric.value}
                        </p>
                      </div>
                    </div>
  
                    {/* Lead + sparkline */}
                    <div className="mt-3 pt-2.5 border-t border-white/10 relative z-10 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold tracking-widest uppercase text-white/40 truncate">
                          {metric.lead}
                        </p>
                        <p className="text-xs text-white/60 truncate">
                          <span className="text-white/40">vs </span>
                          <span className="font-bold">{metric.runnerUp.name}</span>
                          <span className="text-white/40"> · </span>
                          <span className="font-mono">{metric.runnerUp.value}</span>
                        </p>
                      </div>
                      <Sparkline data={metric.trend} positive={metric.trendPositive} width={60} height={22} />
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
  
        </div>
  );
}
