"use client";

// Pull-to-refresh for the installed (standalone) app. A home-screen web app
// has no browser reload button, so pulling down from the very top of a page
// refreshes it. Mounted once from the root layout.
//
// - Only active in `display-mode: standalone`; normal browser tabs keep the
//   browser's own behaviour. Renders nothing during SSR / hydration.
// - Only starts when the page (and whatever scroll container the touch is in)
//   is scrolled to the top, the gesture is mostly vertical, and the touch
//   isn't on a form field, a fixed overlay (dialogs, tab bar, install card)
//   or anything marked `data-no-pull-refresh`.
// - Disabled on the live game table, where a stray pull mid-hand must never
//   reload the page.
// - Server-rendered pages refresh in place with router.refresh(). Every other
//   page loads its data in client effects, which router.refresh() doesn't
//   re-run, so those get a full location.reload().

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "@/lib/groups/nav";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { RefreshCw } from "@/components/icons";
import { useInstallEnvironment } from "@/lib/install-platform";
import { isLiveGameRoute } from "@/components/BottomTabBar";

/** Indicator travel (px) needed to trigger a refresh on release. */
const THRESHOLD = 70;
/** The indicator stops following the finger here. */
const MAX_PULL = 120;
/** Finger px → indicator px; makes the pull feel weighted. */
const RESISTANCE = 0.55;
/** Finger travel before we decide whether the gesture is a vertical pull. */
const LOCK_DISTANCE = 6;
/** Where the spinner rests while a refresh is running. */
const HOLD = 56;
/** Indicator diameter. */
const SIZE = 40;

// Pages whose data comes entirely from server components, so a soft
// router.refresh() is enough. Everything else gets a full reload.
const SOFT_REFRESH_ROUTES = [/^\/leaderboards\/?$/, /^\/recap\/[^/]+\/?$/];

const BLOCKING_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable=''], [data-no-pull-refresh], [role='dialog'], [aria-modal='true']";

function pageAtTop(): boolean {
  const scroller = document.scrollingElement ?? document.documentElement;
  return window.scrollY <= 0 && scroller.scrollTop <= 0;
}

/** Whether a pull may start from this touch target. */
function canPullFrom(target: EventTarget | null): boolean {
  if (document.body.style.overflow === "hidden") return false; // a modal has locked scrolling
  for (
    let el = target instanceof Element ? target : null;
    el && el !== document.body && el !== document.documentElement;
    el = el.parentElement
  ) {
    if (el.matches(BLOCKING_SELECTOR)) return false;
    // Inside a scroll container that isn't at its own top (e.g. a page's
    // inner scroller on tablets): the pull should scroll that instead.
    if (el.scrollTop > 0) return false;
    if (getComputedStyle(el).position === "fixed") return false;
  }
  return true;
}

type Phase = "idle" | "pulling" | "refreshing";

export default function PullToRefresh() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const env = useInstallEnvironment();
  const enabled = env === "installed" && !isLiveGameRoute(pathname);

  const [phase, setPhase] = useState<Phase>("idle");
  const [armed, setArmed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const busy = phase === "refreshing" || isPending;

  // Indicator travel, and the NavBar's bottom edge (measured per gesture) so
  // the indicator slides out from underneath the bar.
  const pull = useMotionValue(0);
  const top = useMotionValue(0);
  const y = useTransform([top, pull], ([t, p]: number[]) => t + p - SIZE);
  const opacity = useTransform(pull, [0, 24], [0, 1]);
  const rotate = useTransform(pull, [0, THRESHOLD], [0, 300]);
  const scale = useTransform(pull, [0, THRESHOLD], [0.6, 1]);

  // Touch listeners are bound once per enable, so they read this via a ref.
  const busyRef = useRef(false);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  // Slide the indicator away once nothing is pulling or refreshing.
  useEffect(() => {
    if (phase === "idle" && !isPending) {
      animate(pull, 0, { duration: 0.25, ease: "easeOut" });
    }
  }, [phase, isPending, pull]);

  useEffect(() => {
    if (!enabled) return;

    let mode: "idle" | "maybe" | "pulling" = "idle";
    let startX = 0;
    let startY = 0;
    let wasArmed = false;

    const refresh = () => {
      setPhase("refreshing");
      animate(pull, HOLD, { type: "spring", stiffness: 400, damping: 32 });
      if (SOFT_REFRESH_ROUTES.some((re) => re.test(window.location.pathname))) {
        startTransition(() => router.refresh());
        // Keep the spinner up for a beat even if the refresh is instant;
        // `isPending` holds it for as long as the refresh actually takes.
        window.setTimeout(() => setPhase("idle"), 500);
      } else {
        // Give the spinner a frame to show before the page goes away.
        window.setTimeout(() => window.location.reload(), 150);
      }
    };

    const endPull = (commit: boolean) => {
      const wasPulling = mode === "pulling";
      mode = "idle";
      if (!wasPulling) return;
      setArmed(false);
      if (commit && pull.get() >= THRESHOLD) refresh();
      else setPhase("idle");
    };

    const onStart = (e: TouchEvent) => {
      mode = "idle";
      if (busyRef.current || e.touches.length !== 1) return;
      if (!pageAtTop() || !canPullFrom(e.target)) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      mode = "maybe";
    };

    const onMove = (e: TouchEvent) => {
      if (mode === "idle") return;
      if (e.touches.length !== 1) {
        endPull(false);
        return;
      }
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (mode === "maybe") {
        if (Math.abs(dx) < LOCK_DISTANCE && Math.abs(dy) < LOCK_DISTANCE) return;
        // Scrolling down, swiping sideways (carousels), or no longer at the
        // top: not ours.
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || !pageAtTop()) {
          mode = "idle";
          return;
        }
        mode = "pulling";
        const nav = document.querySelector("body > nav");
        top.set(nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0);
        wasArmed = false;
        setPhase("pulling");
      }

      // We own this gesture now: stop the page's rubber-band bounce where the
      // browser still lets us.
      if (e.cancelable) e.preventDefault();
      const distance = Math.min(MAX_PULL, Math.max(0, dy) * RESISTANCE);
      pull.set(distance);
      const nowArmed = distance >= THRESHOLD;
      if (nowArmed !== wasArmed) {
        wasArmed = nowArmed;
        setArmed(nowArmed);
        if (nowArmed) navigator.vibrate?.(10);
      }
    };

    const onEnd = () => endPull(true);
    const onCancel = () => endPull(false);

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
      endPull(false);
    };
  }, [enabled, pull, top, router]);

  if (env !== "installed") return null;

  const lit = armed || busy;
  return (
    <>
      <motion.div
        aria-hidden="true"
        style={{ y, opacity }}
        className="fixed top-0 left-1/2 -ml-5 z-40 w-10 h-10 pointer-events-none"
      >
        <motion.div
          style={{ rotate, scale }}
          className={`w-10 h-10 rounded-full flex items-center justify-center bg-[#070909]/90 backdrop-blur-xl border transition-[border-color,box-shadow] duration-200 ${
            lit
              ? "border-[#7DFF62]/60 shadow-[0_0_20px_rgba(57,255,20,0.5)]"
              : "border-white/15 shadow-[0_6px_20px_rgba(0,0,0,0.5)]"
          }`}
        >
          <RefreshCw
            size={18}
            strokeWidth={2.5}
            className={`text-[#7DFF62] ${lit ? "drop-shadow-[0_0_6px_rgba(57,255,20,0.8)]" : "opacity-70"} ${busy ? "animate-spin" : ""}`}
          />
        </motion.div>
      </motion.div>
      <span role="status" className="sr-only">
        {busy ? "Refreshing" : ""}
      </span>
    </>
  );
}
