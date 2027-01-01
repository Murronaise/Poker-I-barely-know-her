"use client";

// Phone-style bottom tab bar, shown below the `md` breakpoint and mounted once
// from the root layout. It replaces the hamburger menu as the main way around
// the site on phones (the NavBar's mobile menu now only holds account items
// and the less-used pages).
//
// - Renders an in-flow spacer as well as the fixed bar, so the footer and the
//   end of every page scroll clear of it. On routes where the bar is hidden,
//   the spacer goes too.
// - Hidden on the live game table (/games/[id]): that screen is a
//   no-distractions zone during play.
// - Safe-area aware: the bar pads itself above the iPhone home indicator.
// - While a game is live, a "Live game on" strip sits on top of the bar on
//   every page, so it's always one tap away: the host gets "Open table",
//   everyone else gets "Watch".

import Link, { usePathname } from "@/lib/groups/nav";
import { SnowCap } from "@/components/festive/Festive";
import { useEffect, useState } from "react";
import { Brass, ChevronRight } from "@/components/icons";
import { noteTap, tabFor, type TabId } from "@/lib/page-moves";
import { useLiveGameLink } from "@/lib/use-live-game-link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

// /games/<segment> children that are ordinary pages, not a live game id.
const RESERVED_GAME_SEGMENTS = new Set(["poll", "create", "history"]);

/**
 * True on the live game table, `/games/[id]`. `/games/poll`, `/games/create`
 * and anything under `/games/history/` share the prefix but are ordinary
 * pages. Shared by the tab bar, pull-to-refresh and the install card.
 */
export function isLiveGameRoute(pathname: string): boolean {
  const match = pathname.match(/^\/games\/([^/]+)\/?$/);
  return match !== null && !RESERVED_GAME_SEGMENTS.has(match[1]);
}

/**
 * `null` until Supabase reports the stored session (no network call: the
 * INITIAL_SESSION event reads local storage), then whether someone is signed in.
 */
function useSignedIn(): boolean | null {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return signedIn;
}

type Tab = {
  id: TabId;
  href: string;
  label: string;
  /** Red pulsing dot on the icon. */
  live?: boolean;
  ariaLabel?: string;
};

export default function BottomTabBar() {
  const pathname = usePathname() || "/";
  const signedIn = useSignedIn();
  // Same source as the NavBar's LIVE badge and Home, so they always agree.
  const live = useLiveGameLink();
  // The pill goes at the tap, without waiting for the page. Once a page
  // appears, it's that page's tab again.
  const [tapped, setTapped] = useState<TabId | null>(null);
  const [page, setPage] = useState(pathname);
  if (page !== pathname) {
    setPage(pathname);
    setTapped(null);
  }

  // Setting up a game has its own bar along the bottom, with the way to start it.
  if (isLiveGameRoute(pathname) || pathname === "/games/create") return null;

  // No point offering the page they're already on.
  const strip = live && live.href !== pathname ? live : null;

  const current = tapped ?? tabFor(pathname);
  const tabs: Tab[] = [
    { id: "home", href: "/", label: "Home" },
    {
      id: "games",
      href: "/games",
      label: "Games",
      live: Boolean(live),
      ariaLabel: live ? "Games (live game in progress)" : undefined,
    },
    { id: "polls", href: "/games/poll", label: "Polls" },
    { id: "players", href: "/players", label: "Players" },
    {
      id: "me",
      // While the session is still unknown, /account is the safe default: it
      // sends signed-out visitors on to /login itself.
      href: signedIn === false ? "/login" : "/account",
      label: "Me",
      ariaLabel: signedIn === false ? "Me (log in)" : "Me (account)",
    },
  ];

  return (
    <>
      {/* In-flow spacer: same height as the fixed bar below (plus the live
          strip when it shows). */}
      <div
        aria-hidden="true"
        className={`md:hidden shrink-0 ${
          strip
            ? "h-[calc(7rem+env(safe-area-inset-bottom,0px))]"
            : "h-[calc(4rem+env(safe-area-inset-bottom,0px))]"
        }`}
      />

      <nav
        aria-label="Main"
        data-still="tab-bar"
        className="md:hidden fixed inset-x-0 bottom-0 z-50 safe-pb safe-px border-t border-white/10 bg-[#070909] backdrop-blur-xl shadow-[0_-12px_40px_rgba(0,0,0,0.55)] select-none animate-fade-up [-webkit-tap-highlight-color:transparent]"
      >
        <SnowCap kind="bar" />

        {strip && (
          <Link
            href={strip.href}
            aria-label={strip.role === "host" ? "Live game in progress: open the table" : "Live game in progress: watch it"}
            className="group relative flex items-center gap-2.5 h-10 mx-2 mt-2 px-3 rounded-xl bg-red-500/10 border border-red-500/35 shadow-[0_0_18px_rgba(255,111,97,0.18)] active:scale-[0.98] transition-transform animate-fade-up"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
            </span>
            <span className="text-sm font-black text-red-400">
              Live game on
            </span>
            <span className="ml-auto inline-flex items-center gap-1 text-sm font-black text-white/85">
              {strip.role === "host" ? "Open table" : "Watch"}
              <ChevronRight size={14} aria-hidden="true" className="text-red-400" />
            </span>
          </Link>
        )}

        <ul className="relative grid grid-cols-5 h-16 px-1">
          {tabs.map((tab) => {
            const active = current === tab.id;
            return (
              <li key={tab.id} className="flex">
                <Link
                  href={tab.href}
                  onClick={() => {
                    noteTap(tab.href, "tab");
                    setTapped(tab.id);
                  }}
                  aria-current={active ? "page" : undefined}
                  aria-label={tab.ariaLabel}
                  className={`relative flex-1 flex flex-col items-center justify-center gap-1 min-h-11 min-w-11 rounded-xl transition-[color,transform] duration-150 active:scale-95 ${
                    active ? "text-[#7DFF62] [text-shadow:0_0_12px_#39ff14]" : "text-[#C9C4B8] hover:text-white"
                  }`}
                >
                  <span className="relative">
                    {/* The same picture in green, and an underline, so it isn't only the colour that says where you are. */}
                    <Brass name={active ? `${tab.id}-on` : tab.id} size={25} className={active ? "drop-shadow-[0_0_7px_rgba(57,255,20,0.55)]" : ""} />
                    {tab.live && (
                      <span className="absolute -top-0.5 -right-1 flex h-2 w-2" aria-hidden="true">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                      </span>
                    )}
                  </span>
                  <span className={`relative text-sm font-semibold leading-none ${active ? "after:absolute after:inset-x-0 after:-bottom-[5px] after:h-0.5 after:rounded-full after:bg-[#7DFF62]" : ""}`}>
                    {tab.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
