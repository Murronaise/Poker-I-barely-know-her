// How pages move on phones: "Slide over" (to-do 5.14).
//
// The rules (what slides, and which way) and the memory of where you were on
// each page. `PageMoves` does the moving, and the styles are in globals.css.

/** Below Tailwind's `md`: the page itself scrolls and the bottom tabs show. */
export const PHONE = "(max-width: 767px)";

export type TabId = "home" | "games" | "polls" | "players" | "me";

const TAB_ORDER: TabId[] = ["home", "games", "polls", "players", "me"];
const ME_ROUTES = ["/account", "/login", "/signup", "/forgot-password", "/reset-password"];

const under = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(base + "/");

/** Which bottom tab a page belongs to. */
export function tabFor(pathname: string): TabId | null {
  if (pathname === "/") return "home";
  // Polls live under /games, so check them before the Games tab.
  if (under(pathname, "/games/poll")) return "polls";
  if (under(pathname, "/games")) return "games";
  if (under(pathname, "/players") || under(pathname, "/profile")) return "players";
  if (ME_ROUTES.some((route) => under(pathname, route))) return "me";
  return null;
}

/** Pages that take over the screen, or come before you're in. They just appear. */
const STILL = [
  /^\/games\/(?!(poll|create)$|history\/)[^/]+/, // the live table, watching it, and the TV
  /^\/(login|signup|forgot-password|reset-password)$/,
  /^\/(in|rsvp|recap|offline)(\/|$)/,
];

/** Does going from one page to another slide, or just change? */
export function slides(from: string, to: string): boolean {
  return from !== to && ![from, to].some((path) => STILL.some((still) => still.test(path)));
}

/** open: in from the right. back: off to the right. left and right: the tabs. */
export type Way = "open" | "back" | "left" | "right";

/** What a tap says about the page it asks for, when that page isn't just being opened. */
let tapped: { path: string; as: "tab" | "back" } | null = null;

export function noteTap(href: string, as: "tab" | "back") {
  tapped = { path: href.split(/[?#]/)[0], as };
}

/** Which way a page comes in. A tab moves the way the green pill does. */
export function wayTo(from: string, to: string): Way {
  const as = tapped?.path === to ? tapped.as : "open";
  tapped = null;
  if (as !== "tab") return as;
  const at = (path: string) => TAB_ORDER.indexOf(tabFor(path) ?? "home");
  return at(to) > at(from) ? "right" : "left";
}

/** One page you've been on, how far down it you were, and how tall it was. */
export type Stop = { path: string; y: number; tall: number };
export type Trail = { stops: Stop[]; at: number };

const MAX_STOPS = 50;

export const startTrail = (path: string): Trail => ({ stops: [{ path, y: 0, tall: 0 }], at: 0 });

/** A tap on something new: it goes after this page, and anything ahead is forgotten. */
export function goOn({ stops, at }: Trail, path: string): Trail {
  const next = [...stops.slice(0, at + 1), { path, y: 0, tall: 0 }].slice(-MAX_STOPS);
  return { stops: next, at: next.length - 1 };
}

/** The phone's own Back or Forward: the nearest place this page was seen, looking back first. */
export function goTo({ stops, at }: Trail, path: string): { trail: Trail; way: Way } {
  for (let step = 1; step < stops.length; step++) {
    for (const i of [at - step, at + step]) {
      if (stops[i]?.path === path) return { trail: { stops, at: i }, way: i < at ? "back" : "open" };
    }
  }
  return { trail: startTrail(path), way: "back" };
}

/** Reads a trail saved before a refresh. Starts afresh if it isn't for this page. */
export function readTrail(saved: string | null, path: string): Trail {
  try {
    const { stops, at } = JSON.parse(saved ?? "") as Trail;
    const sound = stops.every((s) => typeof s.path === "string" && Number.isFinite(s.y) && Number.isFinite(s.tall));
    if (sound && stops[at].path === path) return { stops, at };
  } catch {
    // Nothing saved, or it's no use.
  }
  return startTrail(path);
}
