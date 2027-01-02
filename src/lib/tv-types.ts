// What the server tells a TV, and what a host's phone hears back. The words and
// numbers come ready-made, so the TV only has to draw them. Its script
// (public/tv-art/tv.js) is plain old JavaScript and can't import this file, so
// change the two together.

import type { Back, Felt, Night } from "./table-looks";

/** The cloth on the table, and the backs of the cards. */
export type TvLook = { cloth: Felt | Night; cards: Back | Night };

/** Someone on the rail, as a playing card. */
export type TvPerson = {
  name: string;
  /** Goes straight in an <img>. Null = a plain card with their initial. */
  photo: string | null;
};

export type TvPlayer = TvPerson & {
  /** What they've put in: "£50". */
  money: string;
  /** "out" lost the lot. "left" cashed out early and took money with them. */
  is: "in" | "out" | "left";
  /** Only when they've "left": what they took, "£80". */
  took?: string;
  /** It's their birthday (the host's Table look). */
  star?: true;
};

/** A game's on. */
export type TvGame = {
  show: "game";
  id: string;
  look: TvLook;
  clock: {
    /** Milliseconds left when this was sent, never below 0. The TV counts down from here itself. */
    left: number;
    /** How long the level lasts, in milliseconds, for the strip of light. */
    of: number;
    running: boolean;
    /** It's a scheduled break, not a level. */
    break: boolean;
  };
  /** The host has the End Game list open, so chips are being typed in and nobody's really leaving. */
  counting: boolean;
  /** Goes up with each level, by several if the host's phone was asleep. A host correcting the blinds adds one too. */
  level: number;
  /** In pence, to tell blinds going up from the host putting them right. */
  bigBlind: number;
  /** ["30p", "60p"] */
  blinds: [string, string];
  /** What's after this: "50p / £1", "a 15 minute break", or null on the last level. */
  next: string | null;
  /** How long this level lasts: "20 minutes". */
  lasts: string;
  /** "£325" */
  pot: string;
  /** What goes under it: "in the pot", "in prizes", "chips in play". */
  potIs: string;
  /** In the host's own order, which doesn't change as people go out. */
  players: TvPlayer[];
};

/** Between games. */
export type TvNext = {
  show: "next";
  look: TvLook;
  /** Over the clock: "Next game". */
  label: string;
  /** The big word: "Tonight", "Tomorrow", "Friday". */
  word: string;
  /** Under it: "8 January, 7:30pm. 6 in." */
  line: string;
  /** Who's in. */
  people: TvPerson[];
  /** When it starts, "19:30", once the night's locked in. The clock shows it. */
  starts?: string;
  /** There's a game tonight, so a table could open any minute. */
  tonight: boolean;
};

/** A game's just finished. */
export type TvWinner = {
  show: "winner";
  /** The same id it had while it was live. */
  id: string;
  look: TvLook;
  /** One person, or more if they tied. */
  winners: TvPerson[];
  /** "Tony won the night" */
  title: string;
  /** "+£140" */
  money: string;
  others: TvPerson[];
};

export type TvShow = TvGame | TvNext | TvWinner;

/** Five cards for a host to tap. */
export type TvCode = {
  show: "code";
  /** As they're drawn: "K", "7", "10"... */
  cards: string[];
  /** Milliseconds until they run out. */
  left: number;
  /** The address behind the big card. Draw `path` on a square `size` units wide. */
  qr: { size: number; path: string };
  look: TvLook;
};

/**
 * What /api/tv/screen answers. `v` changes with every release, and the page
 * reloads itself when it does. "deal" = this TV isn't connected (or it's been
 * forgotten, or its cards ran out), so it should ask for five new ones.
 */
export type TvAnswer = { v: string } & (TvShow | TvCode | { show: "deal" });

/** A connected TV, in the host's sheet. */
export type HostTv = {
  id: string;
  /** "TCL TV" */
  name: string;
  on: boolean;
  /** "On now", or "Last on 18 December". */
  seen: string;
};

/** GET /api/tv/screens. `showing` is what every connected TV has on it now; null if that couldn't be worked out. */
export type HostTvs = { ok: true; tvs: HostTv[]; showing: TvShow | null };
/** POST /api/tv/screens { cards: "K742A" } */
export type HostConnected = { ok: true; tv: HostTv; showing: TvShow | null };
/** Any of them, when it didn't work. `error` is ready to show. */
export type HostTvError = { ok: false; error: string };
