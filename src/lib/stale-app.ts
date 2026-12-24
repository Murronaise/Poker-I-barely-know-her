import { askSite } from "@/lib/groups/ask-site";

// Some parts of the app are only fetched when they're needed. If it's been
// updated since the page was opened, the old parts are gone, so the first tap
// on one breaks the page. "Try again" can't fix that: only a fresh page can.

const LAST_FRESH_START = "pt_fresh_start";
/** Once a minute at most, so a part that's really missing can't reload for ever. */
const AGAIN_AFTER_MS = 60_000;

/** Did this break because part of the app couldn't be fetched? */
export function isMissingPart(error: { name?: string; message?: string } | null | undefined): boolean {
  return (
    error?.name === "ChunkLoadError" ||
    /loading (css )?chunk|failed to load chunk|dynamically imported module|importing a module script failed/i.test(
      error?.message ?? "",
    )
  );
}

/**
 * Opens the page again with the newest version. Makes sure the site can be
 * reached first: without signal a reload would swap a live table for the
 * offline page. `asked` is when they tapped for it.
 */
export async function freshStart(asked = false): Promise<"reloading" | "no-signal" | "just-did"> {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(LAST_FRESH_START) ?? 0);
  } catch {
    // Can't remember, so only when asked.
    if (!asked) return "just-did";
  }
  if (!asked && Date.now() - last < AGAIN_AFTER_MS) return "just-did";
  try {
    const reply = await askSite("/api/server-time", { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!reply.ok) return "no-signal";
  } catch {
    return "no-signal";
  }
  try {
    sessionStorage.setItem(LAST_FRESH_START, String(Date.now()));
  } catch {
    // Asked for, so go ahead.
  }
  window.location.reload();
  return "reloading";
}
