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
  /** iPhone / iPad in Safari: Share → Add to Home Screen. */
  | "ios-safari"
  /** iPhone / iPad in Chrome, Firefox, Edge or an in-app browser. */
  | "ios-other-browser"
  /** Android: Chromium's own install prompt (beforeinstallprompt). */
  | "android"
  /** Desktop and anything else. */
  | "desktop";

const STANDALONE_QUERY = "(display-mode: standalone)";

// Third-party iOS browsers and in-app web views (Facebook, Instagram, Google
// app, LINE). Add to Home Screen with working web push is most reliable from
// Safari itself, so these get told to switch.
const IOS_NON_SAFARI = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\//;

export function isRunningStandalone(): boolean {
  if (window.matchMedia(STANDALONE_QUERY).matches) return true;
  // iOS Safari's legacy flag, still the most reliable signal on older iOS.
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function detectInstallEnvironment(): InstallEnvironment {
  if (isRunningStandalone()) return "installed";

  const ua = navigator.userAgent;
  // iPadOS 13+ reports a desktop Mac user agent; touch support gives it away.
  const isIPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || isIPadOS) {
    // Real Safari always carries a "Safari/" token; bare WKWebViews don't.
    if (IOS_NON_SAFARI.test(ua) || !/Safari\//.test(ua)) return "ios-other-browser";
    return "ios-safari";
  }
  if (/Android/i.test(ua)) return "android";
  return "desktop";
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
