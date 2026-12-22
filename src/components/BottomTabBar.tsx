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

import Link from "next/link";
import { SnowCap } from "@/components/festive/Festive";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { motion } from "framer-motion";
import {
  ChevronRight,
  CircleUserRound,
  House,
  Spade,
  Users,
  Vote,
  type LucideProps,
} from "lucide-react";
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

type TabId = "home" | "games" | "polls" | "players" | "me";

const ME_ROUTES = ["/account", "/login", "/signup", "/forgot-password", "/reset-password"];

const under = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(base + "/");

function activeTabFor(pathname: string): TabId | null {
  if (pathname === "/") return "home";
  // Polls live under /games, so check them before the Games tab.
  if (under(pathname, "/games/poll")) return "polls";
  if (under(pathname, "/games")) return "games";
  if (under(pathname, "/players") || under(pathname, "/profile")) return "players";
  if (ME_ROUTES.some((route) => under(pathname, route))) return "me";
  return null;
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
  icon: ComponentType<LucideProps>;
  /** Red pulsing dot on the icon. */
  live?: boolean;
  ariaLabel?: string;
};

export default function BottomTabBar() {
  const pathname = usePathname() || "/";
  const signedIn = useSignedIn();
  // Same source as the NavBar's LIVE badge and Home, so they always agree.
  const live = useLiveGameLink();

  if (isLiveGameRoute(pathname)) return null;

  // No point offering the page they're already on.
  const strip = live && live.href !== pathname ? live : null;

  const current = activeTabFor(pathname);
  const tabs: Tab[] = [
    { id: "home", href: "/", label: "Home", icon: House },
    {
      id: "games",
      href: "/games",
      label: "Games",
      icon: Spade,
      live: Boolean(live),
      ariaLabel: live ? "Games (live game in progress)" : undefined,
    },
    { id: "polls", href: "/games/poll", label: "Polls", icon: Vote },
    { id: "players", href: "/players", label: "Players", icon: Users },
    {
      id: "me",
      // While the session is still unknown, /account is the safe default: it
      // sends signed-out visitors on to /login itself.
      href: signedIn === false ? "/login" : "/account",
      label: "Me",
      icon: CircleUserRound,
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
        className="md:hidden fixed inset-x-0 bottom-0 z-50 safe-pb safe-px border-t border-white/10 bg-[#0E1117]/90 backdrop-blur-xl shadow-[0_-12px_40px_rgba(0,0,0,0.55)] select-none animate-fade-up [-webkit-tap-highlight-color:transparent]"
      >
        {/* Neon hairline, mirroring the one along the top of the NavBar */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#39FF14]/40 to-transparent opacity-60"
        />
        <SnowCap kind="bar" />

        {strip && (
          <Link
            href={strip.href}
            aria-label={strip.role === "host" ? "Live game in progress: open the table" : "Live game in progress: watch it"}
            className="group relative flex items-center gap-2.5 h-10 mx-2 mt-2 px-3 rounded-xl bg-red-500/10 border border-red-500/35 shadow-[0_0_18px_rgba(239,68,68,0.18)] active:scale-[0.98] transition-transform animate-fade-up"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
            </span>
            <span className="text-xs font-black tracking-widest uppercase text-red-400">
              Live game on
            </span>
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-black tracking-widest uppercase text-white/80">
              {strip.role === "host" ? "Open table" : "Watch"}
              <ChevronRight size={14} aria-hidden="true" className="text-red-400" />
            </span>
          </Link>
        )}

        <ul className="grid grid-cols-5 h-16 px-1">
          {tabs.map((tab) => {
            const active = current === tab.id;
            const Icon = tab.icon;
            return (
              <li key={tab.id} className="flex">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={tab.ariaLabel}
                  className={`relative flex-1 flex flex-col items-center justify-center gap-1 min-h-11 min-w-11 rounded-xl transition-[color,transform] duration-150 active:scale-95 ${
                    active ? "text-[#39FF14]" : "text-white/60 hover:text-white/80"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="bottomTabActive"
                      aria-hidden="true"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      className="absolute inset-x-1 inset-y-1.5 rounded-xl bg-[#39FF14]/10 border border-[#39FF14]/25 shadow-[0_0_18px_rgba(57,255,20,0.2)]"
                    >
                      {/* Glowing notch on the bar's top edge */}
                      <span className="absolute -top-[7px] inset-x-3 h-0.5 rounded-full bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.9)]" />
                    </motion.span>
                  )}

                  <span className="relative">
                    <Icon
                      size={22}
                      strokeWidth={active ? 2.4 : 2}
                      aria-hidden="true"
                      className={active ? "drop-shadow-[0_0_6px_rgba(57,255,20,0.7)]" : undefined}
                    />
                    {tab.live && (
                      <span className="absolute -top-0.5 -right-1 flex h-2 w-2" aria-hidden="true">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                      </span>
                    )}
                  </span>
                  <span className="relative text-xs font-black tracking-widest uppercase leading-none">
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
