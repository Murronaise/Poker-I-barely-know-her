"use client";

// Floating "add to home screen" card, mounted once from the root layout.
//
// - iPhone / iPad in Safari: three illustrated steps (menu → Share → View
//   More → Add to Home Screen → open it and turn on notifications). iOS only delivers web push
//   to home-screen apps, so this is how friends get game-weekend reminders.
// - iPhone / iPad in Chrome, Edge, Firefox…: that browser's own steps (they
//   can add to the home screen themselves since iOS 16.4).
// - iPhone / iPad inside another app's built-in browser (WhatsApp, Instagram…):
//   an "Open in Safari" button, with copy-the-link as the fallback.
// - Android / Chromium: captures `beforeinstallprompt` and offers a one-tap
//   "Install app" button instead of Chrome's own mini-infobar.
// - Desktop, already-installed (standalone) sessions, the live game table
//   and the /install page itself: renders nothing.
//
// Renders nothing on the server and during hydration (every store below has a
// "hidden" server snapshot), so there is no hydration mismatch.

import { useId, useSyncExternalStore, type ComponentType } from "react";
import Image from "next/image";
import Link, { usePathname } from "@/lib/groups/nav";
import { isInvitePath } from "@/lib/invite-words";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Compass,
  Download,
  Menu,
  Share,
  SquarePlus,
  X,
  type LucideProps,
} from "@/components/icons";
import { toast } from "sonner";
import {
  copySiteLink,
  iosAppName,
  openInSafari,
  useInstallEnvironment,
} from "@/lib/install-platform";
import { isLiveGameRoute } from "@/components/BottomTabBar";

// ---------------------------------------------------------------------------
// Dismissal: an X stores a timestamp; the card stays away for 14 days.

const DISMISS_KEY = "pt:installPromptDismissedAt";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

const dismissListeners = new Set<() => void>();
// Fallback for when localStorage throws (private mode, blocked storage), so
// the X still works for the rest of this page load.
let dismissedThisPageLoad = false;

function readDismissed(): boolean {
  if (dismissedThisPageLoad) return true;
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY));
    return at > 0 && Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

function subscribeDismissed(onChange: () => void) {
  dismissListeners.add(onChange);
  window.addEventListener("storage", onChange); // dismissed in another tab
  return () => {
    dismissListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function dismissForTwoWeeks() {
  dismissedThisPageLoad = true;
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // Storage unavailable; the in-memory flag above still hides the card.
  }
  dismissListeners.forEach((l) => l());
}

// ---------------------------------------------------------------------------
// Android / Chromium install prompt. Captured at module load rather than in an
// effect, because Chrome can fire `beforeinstallprompt` before hydration
// finishes and never re-fires it for the same page load.

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();
const emitPrompt = () => promptListeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep Chrome's mini-infobar away; we show our own card
    deferredPrompt = e as BeforeInstallPromptEvent;
    emitPrompt();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    emitPrompt();
    toast.success("Poker Tracker installed", {
      description: "Open it from your home screen, then turn on notifications on the Me page.",
    });
  });
}

function subscribePrompt(onChange: () => void) {
  promptListeners.add(onChange);
  return () => {
    promptListeners.delete(onChange);
  };
}

const getPrompt = () => deferredPrompt;
const getServerPrompt = () => null;

/** True once Chromium has offered a one-tap install (used by /install too). */
export function useCanOneTapInstall(): boolean {
  return useSyncExternalStore(subscribePrompt, getPrompt, getServerPrompt) !== null;
}

export async function runInstallPrompt() {
  const ev = deferredPrompt;
  if (!ev) return;
  // The event is single-use; clearing it also slides the card away while
  // Chrome's own dialog is up.
  deferredPrompt = null;
  emitPrompt();
  try {
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    if (outcome === "dismissed") dismissForTwoWeeks();
  } catch {
    // prompt() can reject if the browser decided not to show it; nothing to do.
  }
}

// ---------------------------------------------------------------------------
// Routes where the card must never appear. The live game table at
// /games/[id] is a no-distractions zone during play (see isLiveGameRoute for
// the /games/* pages that are not live games).

export function isQuietRoute(pathname: string) {
  if (pathname === "/install") return true; // the page already says it all
  if (isInvitePath(pathname)) return true; // one thing at a time
  // Logging in or making a login: on a phone the card covers the form.
  if (/^\/(login|signup|forgot-password|reset-password)(\/|$)/.test(pathname)) return true;
  if (pathname.startsWith("/tv/")) return true; // behind the TV's QR code
  return isLiveGameRoute(pathname);
}

// ---------------------------------------------------------------------------

type Variant = "ios-safari" | "ios-browser" | "ios-in-app" | "android";

type Step = {
  icon: ComponentType<LucideProps>;
  title: string;
  hint: string;
};

const IOS_SAFARI_STEPS: Step[] = [
  // iOS 26/27: Share sits in the menu beside the address bar, and Add to
  // Home Screen is behind View More in the share sheet.
  { icon: Menu, title: "Menu, then Share", hint: "☰ or ••• by the address bar" },
  { icon: SquarePlus, title: "Add to Home Screen", hint: "Tap View More first" },
  { icon: BellRing, title: "Open it from Home", hint: "Me → Notifications" },
];

const IOS_BROWSER_STEPS: Step[] = [
  { icon: Share, title: "Tap Share", hint: "Address bar, or the ••• menu" },
  { icon: SquarePlus, title: "Add to Home Screen", hint: "View More if it's hidden" },
  { icon: BellRing, title: "Open it from Home", hint: "Me → Notifications" },
];

const IOS_IN_APP_STEPS: Step[] = [
  { icon: Compass, title: "Open in Safari", hint: "Tap the button below" },
  { icon: Menu, title: "Menu, then Share", hint: "☰ or ••• by the address bar" },
  { icon: SquarePlus, title: "Add to Home Screen", hint: "Tap View More first" },
];

const COPY: Record<Variant, { eyebrow: string; body: string }> = {
  "ios-safari": {
    eyebrow: "Get reminders",
    body: "iPhone only sends game-weekend reminders to home-screen apps.",
  },
  "ios-browser": {
    eyebrow: "Get reminders",
    body: "iPhone only sends game-weekend reminders to home-screen apps. You can add it right from this browser.",
  },
  "ios-in-app": {
    eyebrow: "Open in Safari",
    body: "This app's built-in browser can't add to your home screen. Open the site in Safari first.",
  },
  android: {
    eyebrow: "Install the app",
    body: "One tap puts it on your home screen, ready for game-weekend reminders.",
  },
};

export default function InstallPrompt() {
  const pathname = usePathname() || "/";
  const env = useInstallEnvironment();
  const dismissed = useSyncExternalStore(subscribeDismissed, readDismissed, () => true);
  const installEvent = useSyncExternalStore(subscribePrompt, getPrompt, getServerPrompt);

  let variant: Variant | null = null;
  if (env && !dismissed && !isQuietRoute(pathname)) {
    if (env === "ios-safari" || env === "ios-browser" || env === "ios-in-app") variant = env;
    else if (env === "android" && installEvent) variant = "android";
  }

  return (
    <AnimatePresence>
      {variant && <InstallCard key="install-card" variant={variant} />}
    </AnimatePresence>
  );
}

function InstallCard({ variant }: { variant: Variant }) {
  const titleId = useId();
  const { eyebrow, body } = COPY[variant];
  const steps =
    variant === "ios-safari"
      ? IOS_SAFARI_STEPS
      : variant === "ios-browser"
        ? IOS_BROWSER_STEPS
        : variant === "ios-in-app"
          ? IOS_IN_APP_STEPS
          : null;

  const onOpenSafari = async () => {
    if (await openInSafari("/install")) return;
    const app = iosAppName();
    toast.message("Safari didn't open", {
      description: app
        ? `Tap ••• in ${app} and pick Open in Safari, or copy the link.`
        : "Look for Open in Safari in this app's ••• menu, or copy the link.",
      action: { label: "Copy link", onClick: () => void onCopy() },
    });
  };

  const onCopy = async () => {
    if (await copySiteLink()) {
      toast.success("Link copied", { description: "Open Safari and paste it into the address bar." });
    } else {
      toast.error("Couldn't copy the link", {
        description: `Open Safari and go to ${window.location.host}`,
      });
    }
  };

  return (
    // Below `md` the card sits on top of the <BottomTabBar> (h-16 plus the
    // safe-area inset, which `safe-pb` adds here too) instead of covering it.
    // The bar is always visible wherever this card can show.
    <div data-install-prompt data-still="install-card" className="fixed inset-x-0 bottom-16 md:bottom-0 z-[60] pointer-events-none safe-pb safe-px">
      <motion.aside
        aria-labelledby={titleId}
        initial={{ y: 48, opacity: 0, scale: 0.97 }}
        animate={{
          y: 0,
          opacity: 1,
          scale: 1,
          transition: { type: "spring", damping: 26, stiffness: 260, delay: 1.2 },
        }}
        exit={{ y: 48, opacity: 0, transition: { duration: 0.2 } }}
        className="pointer-events-auto relative mx-3 mb-3 sm:mx-auto sm:max-w-md overflow-hidden rounded-2xl border border-[#7DFF62]/25 bg-[#070909]/85 backdrop-blur-xl shadow-[0_0_40px_rgba(57,255,20,0.15),0_12px_40px_rgba(0,0,0,0.6)]"
      >
        {/* Glass tint + neon hairline */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#7DFF62]/10 via-white/[0.03] to-cyan-400/[0.06] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#7DFF62]/70 to-transparent"
        />

        <div className="relative p-3.5 sm:p-4">
          <button
            type="button"
            onClick={dismissForTwoWeeks}
            aria-label="Dismiss for two weeks"
            className="absolute top-2 right-2 inline-flex items-center justify-center w-9 h-9 rounded-md text-white/55 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-3 pr-8">
            <Image
              src="/icons/icon-192.png"
              alt=""
              width={40}
              height={40}
              className="shrink-0 rounded-xl border border-white/10 shadow-[0_0_18px_rgba(57,255,20,0.35)]"
            />
            <div className="min-w-0">
              <p className="text-sm font-black text-[#7DFF62]">
                {eyebrow}
              </p>
              <h2 id={titleId} className="text-sm sm:text-base font-black tracking-tight leading-tight text-white">
                Get Poker Tracker on your home screen
              </h2>
            </div>
          </div>

          <p className="mt-2 text-xs sm:text-sm text-white/60 leading-snug">{body}</p>

          {steps && (
            <ol className="mt-2.5 grid grid-cols-3 gap-2">
              {steps.map((step, i) => (
                <motion.li
                  key={step.title}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: 1.35 + i * 0.08 } }}
                  className="relative flex flex-col items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-1.5 pt-2.5 pb-2 text-center"
                >
                  <span className="absolute top-1 left-1.5 font-mono text-sm font-black text-white/70">
                    {i + 1}
                  </span>
                  <span className="flex items-center justify-center w-8 h-8 rounded-lg border border-[#7DFF62]/30 bg-[#7DFF62]/10 text-[#7DFF62]">
                    <step.icon size={16} aria-hidden="true" />
                  </span>
                  <span className="text-xs font-bold leading-tight text-white/90">{step.title}</span>
                  <span className="text-xs leading-tight text-white/55">{step.hint}</span>
                </motion.li>
              ))}
            </ol>
          )}

          <div className="mt-2.5 flex items-center justify-between gap-3">
            <Link
              href="/install"
              className="inline-flex items-center gap-1 text-sm font-black text-[#7DFF62]/80 hover:text-[#7DFF62] transition-colors"
            >
              Full instructions
              <ArrowRight size={12} />
            </Link>

            {variant === "android" && (
              <button
                type="button"
                onClick={runInstallPrompt}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#7DFF62]/20 hover:bg-[#7DFF62]/30 border border-[#7DFF62]/50 text-[#7DFF62] font-black text-sm transition-colors hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
              >
                <Download size={14} />
                Install app
              </button>
            )}

            {variant === "ios-in-app" && (
              <button
                type="button"
                onClick={onOpenSafari}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#7DFF62]/20 hover:bg-[#7DFF62]/30 border border-[#7DFF62]/50 text-[#7DFF62] font-black text-sm transition-colors hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]"
              >
                <Compass size={14} />
                Open in Safari
              </button>
            )}
          </div>
        </div>
      </motion.aside>
    </div>
  );
}
