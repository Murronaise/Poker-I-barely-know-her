"use client";

/// <reference types="react/canary" />
// On phones, pages slide over one another instead of just swapping.
//
// React takes a picture of the old page, puts the new one in and hands both to
// the browser to move. It waits until the new page has something to show, so a
// slow signal never freezes the screen. This file says when that happens and
// which way it goes. The looks are in globals.css ("Pages slide") and the rules
// are in lib/page-moves.ts.

import { PresenceContext } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useSyncExternalStore, ViewTransition, type ReactNode } from "react";
import { PHONE, goOn, goTo, readTrail, slides, startTrail, wayTo, type Stop } from "@/lib/page-moves";
import { useIsAdmin } from "@/lib/use-is-admin";

const SAVED = "pt_page_trail";

// There's one screen, so what's on it lives here rather than in React.
let on = false;
let shown: string | null = null;
let tell = () => {};
const watch = (onChange: () => void) => {
  tell = onChange;
  return () => {
    tell = () => {};
  };
};
let trail = startTrail("/");
/** Where the phone's own Back or Forward is heading, until that page appears. */
let heading: (ReturnType<typeof goTo> & { path: string }) | null = null;
let movedAt = -Infinity;

/** Phone-sized, animations left on, and a browser that can do it (Chrome 125, iOS 18.2). */
const canMove = () =>
  window.matchMedia(PHONE).matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
  CSS.supports("selector(:active-view-transition-type(a))");

/** Will this page slide in, from the one on screen? */
export const willSlide = (to: string) => on && shown !== null && slides(shown, to) && canMove();

/** A touch in the middle of a move takes it straight to the end, so the tap lands. */
function finishMove() {
  if (performance.now() - movedAt > 1000) return;
  for (const animation of document.documentElement.getAnimations({ subtree: true })) {
    const { pseudoElement } = animation.effect as KeyframeEffect;
    if (pseudoElement?.startsWith("::view-transition")) animation.finish();
  }
}

let letGo = () => {};

/**
 * Puts a page where you left it (a new one at the top), and holds it there while
 * it fills back in: until it's as tall as it was, or you touch it.
 */
function keepPlace({ y, tall }: Stop) {
  letGo();
  const settled = () => {
    window.scrollTo(0, y);
    return y === 0 || Math.abs(document.documentElement.scrollHeight - tall) < 2;
  };
  if (settled()) return;
  const growing = new ResizeObserver(() => settled() && letGo());
  const late = setTimeout(() => letGo(), 3000);
  letGo = () => {
    growing.disconnect();
    clearTimeout(late);
  };
  growing.observe(document.body);
}

/**
 * What arrives with a moving page is already in place, instead of fading in
 * halfway through the slide. Anything the page adds later still makes its own
 * entrance. (This is how Framer Motion's `AnimatePresence initial={false}` works.)
 */
const inPlace = (pathname: string, moving: boolean) => ({
  id: "page",
  isPresent: true,
  register: () => () => {},
  get initial() {
    return moving && shown !== pathname ? (false as const) : undefined;
  },
});

/** Comes before the page, so its place is set before the page's own effects run. */
function Mover({ pathname, moving }: { pathname: string; moving: boolean }) {
  const arrived = useSyncExternalStore(watch, () => shown, () => null) === pathname;

  useLayoutEffect(() => {
    const from = shown;
    if (from === pathname) return;
    shown = pathname;
    tell();
    if (from === null) {
      try {
        trail = readTrail(sessionStorage.getItem(SAVED), pathname);
      } catch {
        trail = startTrail(pathname);
      }
      return;
    }

    const back = heading?.path === pathname ? heading : null;
    heading = null;
    trail = back ? back.trail : goOn(trail, pathname);
    if (history.scrollRestoration === "manual") keepPlace({ ...trail.stops[trail.at] });
    if (!moving) return;

    document.documentElement.dataset.move = back ? back.way : wayTo(from, pathname);
    movedAt = performance.now();
    // The same as `inPlace`, for entrances done in CSS.
    for (const animation of document.getElementById("main-content")?.getAnimations({ subtree: true }) ?? []) {
      if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
    }
  }, [pathname, moving]);

  // React moves the pages when something inside this changes, and data-page
  // always does. It's off again as soon as the page is here: anything that
  // changes around it counts too, like grey boxes filling in. The same box is
  // the neon line on the moving page's edge.
  return (
    <ViewTransition name="page-edge" default="none" update={moving && !arrived ? "auto" : "none"}>
      <i aria-hidden="true" data-page={pathname} className="fixed inset-y-0 left-0 w-0.5 opacity-0 pointer-events-none" />
    </ViewTransition>
  );
}

export default function PageMoves({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  // Hosts only until it's been tried on a real phone (to-do 5.14), then everyone.
  const isHost = useIsAdmin();
  const moving = willSlide(pathname);

  useEffect(() => {
    let resend: ReturnType<typeof setTimeout>;
    // This has to be listening before the router is, to hold an event back from
    // it. Effects run from the inside out, so it is.
    const onHistory = (event: PopStateEvent) => {
      if (!event.isTrusted) return; // our own, from below
      clearTimeout(resend);
      heading = null;
      const to = window.location.pathname;
      if (history.scrollRestoration !== "manual" || shown === null || to === shown) return;
      heading = { path: to, ...goTo(trail, to) };
      // iPhones slide the page themselves when you swipe from the edge.
      if (event.hasUAVisualTransition !== false || !slides(shown, to) || !canMove()) return;
      // React swaps pages without moving them for as long as this event is being
      // handled, so send it on again just after.
      event.stopImmediatePropagation();
      finishMove();
      resend = setTimeout(() => window.dispatchEvent(new PopStateEvent("popstate", { state: history.state })));
    };
    const onTouch = () => {
      letGo();
      finishMove();
    };
    const onScroll = () => {
      // An open menu pushes the page down, so that isn't the page's own place.
      if (document.getElementById("mobile-nav")) return;
      Object.assign(trail.stops[trail.at], { y: window.scrollY, tall: document.documentElement.scrollHeight });
    };
    const onLeave = () => {
      history.scrollRestoration = "auto"; // the browser looks after a refresh
      try {
        sessionStorage.setItem(SAVED, JSON.stringify(trail));
      } catch {
        // Private browsing: going back after a refresh starts at the top.
      }
    };
    const off = new AbortController();
    const { signal } = off;
    window.addEventListener("popstate", onHistory, { signal, capture: true });
    window.addEventListener("pointerdown", onTouch, { signal, capture: true });
    window.addEventListener("scroll", onScroll, { signal, passive: true });
    window.addEventListener("pagehide", onLeave, { signal });
    return () => {
      off.abort();
      clearTimeout(resend);
    };
  }, []);

  useEffect(() => {
    on = isHost;
    if (!on) return;
    // Without a name set here, React leaves the page itself out of the picture.
    document.documentElement.style.viewTransitionName = "root";
    // From here on we put pages back in their place. Left to it, the browser
    // would scroll the old page before the new one slides in.
    const takeOver = () => {
      history.scrollRestoration = canMove() ? "manual" : "auto";
    };
    if (document.readyState === "complete") takeOver();
    window.addEventListener("pageshow", takeOver);
    return () => window.removeEventListener("pageshow", takeOver);
  }, [isHost]);

  return (
    <PresenceContext.Provider value={inPlace(pathname, moving)}>
      <Mover pathname={pathname} moving={moving} />
      {children}
    </PresenceContext.Provider>
  );
}
