import { askSite } from "@/lib/groups/ask-site";

// Client-side only: best-effort beacon to /api/client-error so a crash in
// production reaches an admin's phone instead of only `console.error`. Used
// by both error boundaries (src/app/error.tsx, src/app/global-error.tsx).
//
// De-dupes via sessionStorage so a reload loop (or React re-invoking the
// boundary) doesn't send a fresh push every time — one alert per distinct
// error message per tab, per 10 minutes.

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export function reportClientError(error: Error & { digest?: string }, path: string): void {
  try {
    const message = error.message || String(error);
    const key = `pt_err_reported:${error.digest ?? message.slice(0, 100)}`;
    const last = Number(sessionStorage.getItem(key) ?? 0);
    const now = Date.now();
    if (now - last < DEDUPE_WINDOW_MS) return;
    sessionStorage.setItem(key, String(now));

    void askSite("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, path, digest: error.digest }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // sessionStorage can throw in private-browsing edge cases — never let
    // error reporting itself cause a problem.
  }
}
