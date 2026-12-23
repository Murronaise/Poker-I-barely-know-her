"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import Sparkline from "@/components/Sparkline";
import Picture from "@/components/Picture";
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

  // The second copy of the cards (for the loop) is added once the page has been
  // drawn: it's off to the side, so nothing on screen moves.
  const [looped, setLooped] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setLooped(true));
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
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


  // Touch: show one whole card at a time. The row rests on a card, then moves
  // to the next, so no award is ever left half cut off (a slow continuous
  // creep meant one nearly always was). The list is doubled, so once the row
  // is in the second copy we jump back one full copy, which looks identical.
  useEffect(() => {
    const scroller = marqueeScrollerRef.current;
    if (!isCoarsePointer || !loaded || !looped || prefersReducedMotion || !scroller) return;
    const timer = setInterval(() => {
      if (isPausedRef.current || isOffscreenRef.current || document.hidden) return;
      const cards = scroller.querySelectorAll<HTMLElement>("[data-marquee-card]");
      const half = cards.length / 2;
      if (half < 2) return;
      const step = cards[1].offsetLeft - cards[0].offsetLeft;
      const loop = cards[half].offsetLeft - cards[0].offsetLeft;
      if (scroller.scrollLeft >= loop) {
        scroller.scrollTo({ left: scroller.scrollLeft - loop, behavior: "instant" });
      }
      scroller.scrollBy({ left: step, behavior: "smooth" });
    }, 4500);
    return () => clearInterval(timer);
  }, [isCoarsePointer, loaded, looped, prefersReducedMotion]);

  // Desktop / fine-pointer: continuous auto-scroll driven by RAF, shifting the
  // inner row with a CSS transform (so click-and-drag can swap in mid-stream).
  // The duplicated content list lets us subtract halfWidth at the wrap point
  // so the loop is seamless.
  useEffect(() => {
    const inner = marqueeRef.current;
    // Half the width is one copy of the list only once both are in.
    if (!inner || isCoarsePointer || !looped) return;

    const measure = () => {
      halfWidthRef.current = inner.scrollWidth / 2;
    };

    const tick = () => {
      if (!dragRef.current?.active && !isPausedRef.current && !isOffscreenRef.current && halfWidthRef.current > 0) {
        posRef.current -= 0.55;
        if (Math.abs(posRef.current) >= halfWidthRef.current) {
          posRef.current += halfWidthRef.current;
        }
        inner.style.transform = `translateX(${posRef.current}px)`;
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
  }, [isCoarsePointer, loaded, looped, prefersReducedMotion]);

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

  const handleMarqueePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d?.active) return;
    d.active = false;

    // setPointerCapture above retargets the browser's own click event to this
    // row, so a card's onClick below never fires for a mouse/trackpad user —
    // only touch (which never captures) reaches it. Hit-test under the
    // release point and navigate here instead, but only on a real release
    // (not a cancelled gesture) with no drag.
    if (e.type === "pointerup" && !d.moved) {
      const card = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-marquee-card]");
      if (card?.dataset.category) {
        router.push(`/leaderboards?category=${card.dataset.category}`);
      }
    }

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
            // [contain:paint]: the row inside keeps re-transforming every RAF
            // frame. Without its own paint containment boundary, that churn
            // was forcing Chrome to re-sample backdrop-blur on OTHER cards
            // elsewhere on the page (Season Race, the stat tiles) every
            // frame too, flickering their top edge though they never move.
            className={`dashboard-marquee-mask py-4 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/50 rounded-xl [contain:paint] ${
              isCoarsePointer
                ? "overflow-x-auto overflow-y-hidden snap-x snap-mandatory [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              {/* The list is doubled so the auto-scroll wrap point
                  (subtract halfWidth) lands on a duplicate and the loop is
                  visually seamless on both desktop transform and mobile
                  scrollLeft. */}
              {!loaded
                ? [0, 1, 2, 3].map((i) => (
                    <Skeleton
                      key={`marquee-skeleton-${i}`}
                      className="w-[320px] sm:w-[340px] md:w-[400px] shrink-0 h-[188px] rounded-2xl border border-white/10"
                    />
                  ))
                : (looped ? [...metrics, ...metrics] : metrics).map((metric, idx) => {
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
                  data-category={metric.categorySlug}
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
                  className="w-[320px] max-w-[calc(100vw-48px)] sm:w-[340px] md:w-[400px] shrink-0 snap-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 rounded-2xl"
                >
                  <div
                    // will-change-transform: this card sits inside a row the RAF
                    // auto-scroll keeps translating every frame; without its own
                    // compositing layer Chrome re-samples the backdrop-blur against
                    // that moving ancestor and the foil line at the top strobes.
                    className="backdrop-blur-2xl border border-[rgba(var(--award-rgb),0.26)] hover:border-[rgba(var(--award-rgb),0.6)] shadow-[0_4px_20px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_0_26px_rgba(var(--award-rgb),0.35),inset_0_1px_0_rgba(255,255,255,0.08)] hover:-translate-y-0.5 transition-all duration-300 rounded-2xl p-4 flex flex-col h-full group select-none relative overflow-hidden will-change-transform"
                    style={{
                      "--award-rgb": metric.themeRgb,
                      background: `radial-gradient(130% 95% at 0% 0%, rgba(${metric.themeRgb},0.17) 0%, rgba(${metric.themeRgb},0.05) 40%, transparent 70%), linear-gradient(160deg, rgba(255,255,255,0.08), rgba(255,255,255,0.02))`,
                    } as React.CSSProperties}
                  >
                    {/* Foil edge along the top, like the rim of a plaque */}
                    <div
                      aria-hidden
                      className="absolute top-0 inset-x-0 h-[2px] pointer-events-none"
                      style={{ background: `linear-gradient(90deg, transparent, rgba(${metric.themeRgb},0.9) 30%, rgba(255,255,255,0.85) 50%, rgba(${metric.themeRgb},0.9) 70%, transparent)` }}
                    />
                    {/* The award's own picture, behind the words */}
                    <span aria-hidden className="award-picture">
                      <Picture name={metric.picture} />
                    </span>
                    {/* Foil shine that sweeps across on hover */}
                    <div
                      aria-hidden
                      className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 pointer-events-none opacity-0 group-hover:opacity-100 translate-x-0 group-hover:translate-x-[520%] transition-[transform,opacity] duration-1000 ease-out motion-reduce:hidden"
                      style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.09), transparent)" }}
                    />

                    {/* Award number, title and what it's for, kept clear of the picture's middle */}
                    <div className="over-picture relative z-10 min-h-[6.75rem] md:min-h-[7.25rem]">
                      <p
                        className="text-xs font-bold uppercase tracking-[0.2em] leading-none"
                        style={{ color: `rgb(${metric.themeRgb})` }}
                      >
                        Award №{String((idx % metrics.length) + 1).padStart(2, "0")}
                      </p>
                      <h3
                        className="mt-1 max-w-[64%] text-[15px] md:text-lg font-black uppercase tracking-wide leading-[1.1] text-white"
                        style={{ textShadow: `0 1px 2px rgb(9 14 20 / 0.85), 0 0 18px rgba(${metric.themeRgb},0.45)` }}
                      >
                        {metric.title}
                      </h3>
                      <p className="mt-2 max-w-[61%] text-[13px] md:text-sm italic text-white/72 leading-snug text-pretty line-clamp-4">
                        “{metric.subtext}”
                      </p>
                    </div>

                    {/* Winner's plinth: avatar + name + value */}
                    <div className="relative z-10 mt-3 flex items-center gap-3 rounded-xl bg-black/25 border border-white/[0.06] px-2.5 py-2">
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
                        {/* Theme-coloured ring with a "1st" pip, medal-style */}
                        <span
                          className="relative block rounded-full p-[2px]"
                          style={{ background: `conic-gradient(from 210deg, rgba(${metric.themeRgb},1), rgba(255,255,255,0.75), rgba(${metric.themeRgb},0.5), rgba(${metric.themeRgb},1))` }}
                        >
                          <span className="block rounded-full bg-[#0E1117] p-[2px]">
                            <PlayerAvatar
                              name={metric.player}
                              avatarUrl={avatarMap[metric.player]}
                              size={50}
                              className="rounded-full pointer-events-none"
                            />
                          </span>
                          <span
                            aria-hidden
                            className="absolute -bottom-1 -right-1 grid place-items-center h-5 min-w-5 px-1 rounded-full text-xs font-black text-[#0E1117] ring-2 ring-[#0E1117]"
                            style={{ background: `rgb(${metric.themeRgb})` }}
                          >
                            1
                          </span>
                        </span>
                      </Link>
                      <div className="min-w-0 flex-1">
                        {/* line-clamp-2 so "Alexander Smith"-length names get a
                            second line instead of vanishing mid-word. */}
                        <p className="text-sm md:text-base font-bold tracking-tight text-white/80 group-hover:text-white transition-colors line-clamp-2 leading-tight break-words">
                          {metric.player}
                        </p>
                        <p
                          className={`text-2xl md:text-[1.7rem] leading-none font-black ${metric.valColor} tabular-nums mt-1`}
                          style={{ textShadow: "0 0 16px color-mix(in srgb, currentColor 45%, transparent)" }}
                        >
                          {metric.value}
                        </p>
                      </div>
                    </div>

                    {/* Margin of victory, runner-up, and the trend line */}
                    <div className="mt-auto pt-3 relative z-10 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className="text-xs font-bold tracking-wider uppercase truncate max-[359px]:whitespace-normal"
                          style={{ color: `rgba(${metric.themeRgb},0.9)` }}
                        >
                          {metric.lead}
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-white/65 min-w-0">
                          <span className="shrink-0 rounded px-1 py-px text-xs leading-tight font-black text-[#0E1117] bg-gradient-to-b from-slate-200 to-slate-400">
                            2ND
                          </span>
                          <span className="truncate">
                            <span className="font-bold text-white/70">{metric.runnerUp.name}</span>
                            <span className="text-white/50"> · </span>
                            <span className="font-mono">{metric.runnerUp.value}</span>
                          </span>
                        </p>
                      </div>
                      <Sparkline data={metric.trend} positive={metric.trendPositive} width={64} height={24} className="shrink-0" />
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
