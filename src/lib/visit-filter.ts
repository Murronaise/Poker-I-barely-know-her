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

/** True for crawlers, link-preview fetchers, headless and test browsers. */
export function isAutomatedUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return true; // real browsers always send one
  return AUTOMATED_UA.test(ua);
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
