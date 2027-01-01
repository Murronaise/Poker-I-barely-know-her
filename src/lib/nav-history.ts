"use client";

// In-app navigation history, so "Back" links can return people to the page
// they actually came from (a profile opened from the leaderboard goes back to
// the leaderboard, not the roster).
//
// A small stack of visited paths lives in sessionStorage (per tab, survives a
// refresh). `useTrackNavigation()` is mounted once (in the NavBar) and pushes
// every route change; landing on the path just below the top is treated as a
// back navigation and pops instead.

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "@/lib/groups/nav";
import { keyHere } from "@/lib/groups/kept";

const KEY = "pt_nav_stack";
const EVENT = "poker-tracker:nav-stack";
const MAX = 30;

function read(): string[] {
  try {
    const raw = sessionStorage.getItem(keyHere(KEY));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

function write(stack: string[]) {
  try {
    sessionStorage.setItem(keyHere(KEY), JSON.stringify(stack.slice(-MAX)));
  } catch {
    // Private mode / quota: back links just fall back to their default.
  }
  window.dispatchEvent(new Event(EVENT));
}

const pathOnly = (path: string) => path.split("?")[0];

const LOGGING_IN = /^\/(login|signup|forgot-password|reset-password|in)(\/|\?|$)/;

/** The stack once `current` is on screen. */
export function visit(stack: string[], current: string): string[] {
  const is = (path: string | undefined) => path !== undefined && pathOnly(path) === pathOnly(current);
  // Same page (refresh, or only the query changed): keep the latest query.
  if (is(stack.at(-1))) return [...stack.slice(0, -1), current];
  if (is(stack.at(-2))) return [...stack.slice(0, -2), current]; // Went back.
  return [...stack, current];
}

/** Record each route change. Mount once, high in the tree. */
export function useTrackNavigation() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) write(visit(read(), pathname + window.location.search));
  }, [pathname]);
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/**
 * Is `previous` the live table (or watch screen) of the very game whose results
 * are at `current`? Once a game is over, going back there only says "Game
 * finished", so its results page uses its normal parent instead.
 */
export function isOwnLiveTable(previous: string, current: string): boolean {
  const id = /^\/games\/history\/([^/]+)$/.exec(pathOnly(current))?.[1];
  if (!id) return false;
  const before = pathOnly(previous);
  return before === `/games/${id}` || before === `/games/${id}/watch`;
}

/**
 * The in-app page visited before this one, or null when this page was opened
 * directly (shared link, home-screen launch, refresh of a first page) or by
 * logging in: nobody wants to go back to that.
 */
export function usePreviousPath(): string | null {
  const pathname = usePathname();
  const snapshot = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(keyHere(KEY)),
    () => null,
  );
  if (!snapshot || !pathname) return null;
  // A new page is drawn just before it's recorded, so count it as visited.
  const previous = visit(read(), pathname).at(-2);
  return !previous || LOGGING_IN.test(previous) || isOwnLiveTable(previous, pathname) ? null : previous;
}

const titleCase = (slug: string) =>
  decodeURIComponent(slug)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Human label for a path, used as "Back to <label>". */
export function labelForPath(path: string): string {
  const p = pathOnly(path);
  if (p === "/") return "Home";
  const seg = p.split("/").filter(Boolean);
  switch (seg[0]) {
    case "games":
      if (seg.length === 1) return "Games";
      if (seg[1] === "poll") return seg.length === 2 ? "Polls" : "Poll";
      if (seg[1] === "history") return "Game";
      if (seg[1] === "create") return "New Game";
      return "Live table";
    case "players":
      return seg[1] === "new" ? "New player" : "Players";
    case "profile":
      return seg[1] ? titleCase(seg[1]) : "Profile";
    case "leaderboards":
      return "Leaderboards";
    case "stats":
      return "Stats";
    case "rivals":
      return "Rivals";
    case "account":
      return "Me";
    case "admin":
      return seg[1] === "visits" ? "Who's about" : "Host tools";
    case "changelog":
      return "What's New";
    case "recap":
      if (!seg[1]) return "Recap";
      return seg[2] === "story" ? `${seg[1]} Story` : `${seg[1]} Recap`;
    case "install":
      return "Install Guide";
    case "privacy":
      return "Your privacy";
    case "how-it-works":
      return "How It Works";
    default:
      return "Previous Page";
  }
}
