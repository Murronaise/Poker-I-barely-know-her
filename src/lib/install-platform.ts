// Works out how (or whether) this browser can put Poker Tracker on the home
// screen. Shared by the floating <InstallPrompt> card and the /install page.
//
// Everything here reads `navigator` / `matchMedia`, so it is exposed through
// `useInstallEnvironment()`, which returns `null` during SSR and hydration
// and the real value straight after. That keeps the server HTML and the
// first client render identical (no hydration mismatch).

import { useSyncExternalStore } from "react";

export type InstallEnvironment =
  /** Already running from the home screen (standalone display mode). */
  | "installed"
  /** iPhone / iPad in Safari: menu → Share → View More → Add to Home Screen. */
  | "ios-safari"
  /**
   * iPhone / iPad in Chrome, Edge, Firefox, Opera or DuckDuckGo. Since iOS
   * 16.4 these can add a home-screen web app themselves (it runs on WebKit,
   * same as Safari's), so they get their own steps instead of "use Safari".
   */
  | "ios-browser"
  /**
   * iPhone / iPad inside another app's built-in browser (WhatsApp,
   * Instagram, Facebook, Messenger, Snapchat, TikTok, X, LinkedIn, the
   * Google app…). These can't add to the home screen at all, so the page
   * has to be opened in Safari first.
   */
  | "ios-in-app"
  /** Android: Chromium's own install prompt (beforeinstallprompt). */
  | "android"
  /** Desktop and anything else. */
  | "desktop";

const STANDALONE_QUERY = "(display-mode: standalone)";

// Full browsers on iOS that can "Add to Home Screen" (iOS 16.4+).
const IOS_BROWSERS: [RegExp, string][] = [
  [/CriOS\//, "Chrome"],
  [/EdgiOS\//, "Edge"],
  [/FxiOS\//, "Firefox"],
  [/OPiOS\/|OPT\//, "Opera"],
  [/DuckDuckGo\//, "DuckDuckGo"],
];

// Apps that open links in their own built-in browser. Checked before the
// browsers above (some in-app views also carry a CriOS-like token).
const IOS_IN_APPS: [RegExp, string][] = [
  [/WhatsApp/i, "WhatsApp"],
  [/Instagram/, "Instagram"],
  [/FBAN\/MessengerForiOS|FB_IAB\/MESSENGER|MessengerLite/, "Messenger"],
  [/FBAN|FBAV|FBIOS/, "Facebook"],
  [/Snapchat/, "Snapchat"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/Twitter/, "X"],
  [/LinkedInApp/, "LinkedIn"],
  [/Pinterest/, "Pinterest"],
  [/Line\//, "LINE"],
  [/Discord/, "Discord"],
  [/GSA\//, "the Google app"],
];

function isAppleMobile(ua: string): boolean {
  // iPadOS 13+ reports a desktop Mac user agent; touch support gives it away.
  const isIPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod/.test(ua) || isIPadOS;
}

export function isRunningStandalone(): boolean {
  if (window.matchMedia(STANDALONE_QUERY).matches) return true;
  // iOS Safari's legacy flag, still the most reliable signal on older iOS.
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function detectInstallEnvironment(): InstallEnvironment {
  if (isRunningStandalone()) return "installed";

  const ua = navigator.userAgent;
  if (isAppleMobile(ua)) {
    if (IOS_IN_APPS.some(([re]) => re.test(ua))) return "ios-in-app";
    if (IOS_BROWSERS.some(([re]) => re.test(ua))) return "ios-browser";
    // Real Safari always carries a "Safari/" token; bare WKWebViews (most
    // in-app browsers we don't know by name) don't.
    if (!/Safari\//.test(ua)) return "ios-in-app";
    return "ios-safari";
  }
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/**
 * Display name of the iOS browser or app we're in ("Chrome", "WhatsApp"…),
 * or null when unknown / not iOS. Client only (reads navigator).
 */
export function iosAppName(): string | null {
  const ua = navigator.userAgent;
  if (!isAppleMobile(ua)) return null;
  for (const [re, name] of IOS_IN_APPS) if (re.test(ua)) return name;
  for (const [re, name] of IOS_BROWSERS) if (re.test(ua)) return name;
  return null;
}

/**
 * Ask iOS to open this site in Safari, using the x-safari-https:// link
 * scheme (iOS 17+). Works from Chrome and the other browsers, and from most
 * in-app browsers (some show an "Open in Safari?" prompt first). Resolves
 * false if, after a moment, we're still on this page, which means it was
 * blocked, so the caller can fall back to copying the link.
 */
export function openInSafari(path = "/install"): Promise<boolean> {
  const url = new URL(path, window.location.origin);
  return new Promise((resolve) => {
    let left = false;
    const onHide = () => {
      if (document.visibilityState === "hidden") left = true;
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.location.href = `x-safari-${url.href}`;
    window.setTimeout(() => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      resolve(left);
    }, 1500);
  });
}

function subscribeDisplayMode(onChange: () => void) {
  const mq = window.matchMedia(STANDALONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

const getServerSnapshot = (): InstallEnvironment | null => null;

/** `null` until mounted on the client, then the detected environment. */
export function useInstallEnvironment(): InstallEnvironment | null {
  return useSyncExternalStore(subscribeDisplayMode, detectInstallEnvironment, getServerSnapshot);
}

/**
 * Copies a link to this site (root by default) so an iOS user stuck in
 * another browser can paste it into Safari. Resolves false when the
 * clipboard is unavailable (common inside in-app browsers).
 */
export async function copySiteLink(path = "/"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${path}`);
    return true;
  } catch {
    return false;
  }
}
