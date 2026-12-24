/**
 * Sanitises a ?next= redirect target. Only same-origin relative paths are
 * returned (pathname + search + hash); anything else becomes "/".
 */
export function safeNext(raw: string | null, origin = "http://localhost"): string {
  if (!raw || !raw.startsWith("/") || /[\x00-\x20\\]/.test(raw)) return "/";
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return "/";
  }
  if (url.origin !== new URL(origin).origin) return "/";
  // "/.//evil.com" tidies up to "//evil.com", which a browser takes for another site.
  if (url.pathname.startsWith("//")) return "/";
  if (/^\/(login|signup)(\/|$)/.test(url.pathname)) return "/";
  return url.pathname + url.search + url.hash;
}
