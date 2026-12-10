// Which visits count as real people for Site Activity.
//
// Automated browsers each look like a brand-new visitor (no cookie, one page),
// so they inflated "Unique Visitors": headless Chrome (link previews,
// crawlers, uptime checks), search bots, and the Claude desktop app's built-in
// browser used while building and testing the site. Local copies of the app
// also write to the live database, so anything served from localhost is
// testing too.

const AUTOMATED_UA =
  /headless|bot\b|bot\/|crawl|spider|slurp|preview|lighthouse|pagespeed|facebookexternalhit|whatsapp|telegram|discord|curl\/|wget|python-requests|node-fetch|axios|vercel|\bClaude\//i;

// Real Chrome on Android reports every phone as "Android 10; K"; a named
// Pixel in a Chrome user agent comes from device emulation (DevTools or a
// test browser's phone mode). App web views ("; wv)") are left alone.
const EMULATED_ANDROID = /Android \d+; Pixel [^;)]*\)(?!.*; wv\)).*Chrome\//;

/** True for crawlers, link-preview fetchers, headless and test browsers. */
export function isAutomatedUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return true; // real browsers always send one
  return AUTOMATED_UA.test(ua) || EMULATED_ANDROID.test(ua);
}

/** Short device description for anonymous visitors, e.g. "iPhone · Safari". */
export function describeDevice(ua: string | null | undefined): string {
  if (!ua) return "Unknown device";
  const device = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows PC"
            : /Linux/.test(ua)
              ? "Linux PC"
              : "Device";
  const browser = /SamsungBrowser/.test(ua)
    ? "Samsung Internet"
    : /EdgiOS|Edg\//.test(ua)
      ? "Edge"
      : /FxiOS|Firefox\//.test(ua)
        ? "Firefox"
        : /CriOS|Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "app";
  return `${device} · ${browser}`;
}

/** True when the site is being served from a local dev/test copy. */
export function isLocalHost(host: string | null | undefined): boolean {
  if (!host) return false;
  const name = host.replace(/:\d+$/, "").toLowerCase();
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]" || name.endsWith(".localhost");
}

/** Visit rows written by test copies (they send a localhost referer). */
export function isLocalReferer(referer: string | null | undefined): boolean {
  if (!referer) return false;
  try {
    return isLocalHost(new URL(referer).host);
  } catch {
    return false;
  }
}

/** Should this stored visit be shown and counted on Site Activity? */
export function isRealVisit(row: { user_agent: string | null; referer: string | null }): boolean {
  return !isAutomatedUserAgent(row.user_agent) && !isLocalReferer(row.referer);
}
