/**
 * Sanitises a ?next= redirect target. Only same-origin relative paths are
 * returned (pathname + search + hash); anything else becomes "/".
 */
export function safeNext(raw: string | null, origin = "http://localhost"): string {
  // eslint-disable-next-line no-control-regex
  if (!raw || !raw.startsWith("/") || /[\x00-\x20\\]/.test(raw)) return "/";
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return "/";
  }
  if (url.origin !== new URL(origin).origin) return "/";
  if (/^\/(login|signup)(\/|$)/.test(url.pathname)) return "/";
  return url.pathname + url.search + url.hash;
}
