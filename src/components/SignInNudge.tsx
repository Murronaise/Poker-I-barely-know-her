"use client";

// Gentle, dismissible "Sign in" nudge for signed-out visitors. Mounted once
// from the root layout.
//
// - Never shown to signed-in users, on auth pages, /offline, /install, TV
//   pages or the host live screen.
// - Appears 4s after the page settles, at most once per browser session, and
//   only from the second page view of the session. Shared game results and
//   polls (where WhatsApp links land) show it on the first view, with copy to
//   match.
// - "Not now" / the close button hide it for 7 days (localStorage).
// - Sits above the phone tab bar; framer-motion honours reduced motion via
//   MotionProvider.
// - Phones: while it's up, a gap of the same height is added to the end of the
//   page, so the last thing on it can always be scrolled clear of the card.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogIn, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isLiveGameRoute } from "@/components/BottomTabBar";

const DISMISS_KEY = "pt:signInNudgeDismissedAt";
const SHOWN_KEY = "pt:signInNudgeShown";
const VIEWS_KEY = "pt:signInNudgeViews";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const SETTLE_MS = 4000;

const QUIET_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/offline",
  "/install",
  "/in", // an invite logs them in itself
];

function isQuietRoute(pathname: string): boolean {
  if (QUIET_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))) return true;
  if (/^\/games\/[^/]+\/tv\/?$/.test(pathname)) return true;
  return isLiveGameRoute(pathname);
}

function copyFor(pathname: string): { text: string; priority: boolean } {
  if (/^\/games\/history\/[^/]+/.test(pathname)) {
    return { text: "Log in to see your stats for this game", priority: true };
  }
  if (pathname === "/games/poll" || pathname.startsWith("/games/poll/")) {
    return { text: "Log in to vote", priority: true };
  }
  return { text: "Log in to vote, see what you owe and track your stats", priority: false };
}

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < WEEK_MS;
  } catch {
    return false;
  }
}

export default function SignInNudge() {
  const pathname = usePathname() || "/";
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  // The path the nudge was shown on; it hides itself when navigating away.
  const [shownOn, setShownOn] = useState<string | null>(null);
  const countedPath = useRef<string | null>(null);
  const viewCount = useRef(0);

  // Signed-in state from the stored session (no network call).
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Count one page view per route change (a ref stops re-runs from
  // double-counting when the signed-in state resolves).
  useEffect(() => {
    if (countedPath.current === pathname) return;
    countedPath.current = pathname;
    try {
      const n = Number(sessionStorage.getItem(VIEWS_KEY) || "0") + 1;
      sessionStorage.setItem(VIEWS_KEY, String(n));
      viewCount.current = n;
    } catch {
      viewCount.current = 1; // storage blocked: every view counts as the first
    }
  }, [pathname]);

  useEffect(() => {
    if (signedIn !== false || isQuietRoute(pathname)) return;
    if (!copyFor(pathname).priority && viewCount.current < 2) return;
    try {
      if (sessionStorage.getItem(SHOWN_KEY) || dismissedRecently()) return;
    } catch {
      return;
    }
    const timer = setTimeout(() => {
      if (dismissedRecently()) return;
      // Both cards sit in the same spot on phones; let the install card
      // have it and try again on a later page view.
      if (document.querySelector("[data-install-prompt]")) return;
      try {
        if (sessionStorage.getItem(SHOWN_KEY)) return;
        sessionStorage.setItem(SHOWN_KEY, "1");
      } catch {
        return;
      }
      setShownOn(pathname);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [signedIn, pathname]);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    setShownOn(null);
  };

  // Hide while the install card is on screen (they share the same spot),
  // reacting to it appearing after the nudge is already visible.
  const [installPromptUp, setInstallPromptUp] = useState(false);
  useEffect(() => {
    const check = () => setInstallPromptUp(Boolean(document.querySelector("[data-install-prompt]")));
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  const { text } = copyFor(pathname);
  const show =
    shownOn === pathname && signedIn === false && !isQuietRoute(pathname) && !installPromptUp;

  return (
    <>
      {show && <div aria-hidden="true" className="h-36 shrink-0 md:hidden" />}
      <AnimatePresence>
        {show && (
          <motion.div
            role="region"
            aria-label="Log in"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ type: "spring", damping: 26, stiffness: 300 }}
            data-still="sign-in-nudge"
            className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 z-[58] flex justify-center px-3 pointer-events-none"
          >
            <div className="pointer-events-auto relative w-full max-w-md rounded-2xl border border-[#39FF14]/30 bg-[#0E1117]/90 backdrop-blur-xl p-4 pr-11 shadow-[0_8px_40px_rgba(0,0,0,0.6),0_0_30px_rgba(57,255,20,0.08)]">
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss"
                className="absolute top-1.5 right-1.5 inline-flex h-9 w-9 items-center justify-center rounded-md text-white/60 hover:text-white hover:bg-white/5 transition-colors"
              >
                <X size={16} />
              </button>
              <p className="text-sm font-semibold text-white/90">{text}</p>
              <div className="mt-3 flex items-center gap-2">
                <Link
                  href={`/login?next=${encodeURIComponent(pathname + window.location.search + window.location.hash)}`}
                  onClick={() => setShownOn(null)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#39FF14]/50 bg-[#39FF14]/20 px-4 text-xs font-black uppercase tracking-widest text-[#39FF14] transition-colors hover:bg-[#39FF14]/30"
                >
                  <LogIn size={14} />
                  Log in
                </Link>
                <button
                  type="button"
                  onClick={dismiss}
                  className="min-h-10 rounded-lg px-3 text-xs font-bold uppercase tracking-widest text-white/60 transition-colors hover:text-white"
                >
                  Not now
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
