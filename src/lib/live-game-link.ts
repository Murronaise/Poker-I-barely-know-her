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
