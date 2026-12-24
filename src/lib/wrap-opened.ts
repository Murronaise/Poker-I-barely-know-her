// Tiny localStorage-backed "has this quarter's wrap been opened" flag —
// backlog F10's Home banner needs to surface a just-finished quarter's wrap
// "until opened, then stay dismissed". Same low-stakes, no-DB pattern as
// InstallPrompt.tsx / SignInNudge.tsx's own dismiss cooldowns, just keyed by
// season id instead of a timestamp, and set permanently rather than for N
// days (there's only ever one wrap per quarter to open).
//
// Client-only; wrapped in try/catch for private-browsing/blocked storage,
// same as every other localStorage read in this app.

import { KEY_END, keyHere } from "@/lib/groups/kept";

const PREFIX = "poker-wrap-opened:";

export function isWrapOpened(seasonId: string): boolean {
  try {
    return localStorage.getItem(keyHere(PREFIX + seasonId)) === "1";
  } catch {
    return false;
  }
}

/** For a script in the page: hides an element if this wrap has been opened, before anything's drawn. */
export function hideIfWrapOpened(seasonId: string, elementId: string): string {
  return `try{if(localStorage.getItem("${PREFIX}${seasonId}"+${KEY_END})==="1")document.getElementById("${elementId}").style.display="none"}catch{}`;
}

export function markWrapOpened(seasonId: string): void {
  try {
    localStorage.setItem(keyHere(PREFIX + seasonId), "1");
  } catch {
    // Private mode / blocked storage: the banner just keeps showing, same
    // fail-open behaviour as the other localStorage-backed dismiss flags.
  }
}
