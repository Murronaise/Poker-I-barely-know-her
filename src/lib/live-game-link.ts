// Which way into the running game this phone should be offered (pure, no I/O).
// The hook that feeds it is use-live-game-link.ts.

/**
 * Who is holding the phone.
 *  - "guest": nobody's logged in (a game can still be run on this device alone).
 *  - "unsure": logged in, but the admin check couldn't be answered (no signal).
 */
export type LiveGameViewer = "guest" | "player" | "admin" | "unsure";

export type LiveGameLink = {
  gameId: string;
  href: string;
  /** "host" goes back to the table; "player" goes to the read-only watch screen. */
  role: "host" | "player";
};

const hostLink = (gameId: string): LiveGameLink => ({ gameId, href: `/games/${gameId}`, role: "host" });
const watchLink = (gameId: string): LiveGameLink => ({ gameId, href: `/games/${gameId}/watch`, role: "player" });

/**
 * Should this phone note the table it has just opened, so the way back to it
 * shows up everywhere? Once per visit only: the page wipes the note when it
 * finds the game has already finished, and noting it again (when the admin
 * check comes back, say) would show "Live game on" for a game that's over.
 */
export function shouldNoteTable({
  tableId,
  seenId,
  viewer,
}: {
  /** The table in the address bar, or null on any other page. */
  tableId: string | null;
  /** The table that was in the address bar the last time this was asked. */
  seenId: string | null;
  viewer: LiveGameViewer | null;
}): boolean {
  // A known player is about to be sent to the watch screen.
  return tableId !== null && tableId !== seenId && viewer !== "player";
}

/**
 * `resumableId` is the game this phone could carry on hosting; `watchableId`
 * is the game any logged-in player can follow.
 *
 * A known player never gets the host's link: opening the host's address leaves
 * the game's id on their phone, which used to make Home say "Your game's
 * running". Someone we can't check still gets it, so a host with no signal can
 * always get back to their own table.
 */
export function pickLiveGameLink({
  viewer,
  resumableId,
  watchableId,
}: {
  /** null while it's still being looked up. */
  viewer: LiveGameViewer | null;
  resumableId: string | null;
  watchableId: string | null;
}): LiveGameLink | null {
  switch (viewer) {
    case null:
      return null;
    case "admin":
    case "guest":
      return resumableId ? hostLink(resumableId) : null;
    case "player":
      return watchableId ? watchLink(watchableId) : null;
    case "unsure":
      if (resumableId) return hostLink(resumableId);
      return watchableId ? watchLink(watchableId) : null;
  }
}
