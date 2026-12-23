// How the live table can look: the felt, the card backs and the special nights.
// The host picks (see _live/TableLookSheet.tsx) and it's saved with the game, so
// players' phones and the TV follow. The colours are in src/app/table-looks.css
// and the artwork is in public/looks.

import { isFestive } from "./festive";

export const FELTS = {
  green: "Classic green",
  blue: "Midnight blue",
  red: "Burgundy",
  purple: "Royal purple",
  black: "High roller",
  pink: "Flamingo",
} as const;

export const BACKS = {
  neon: "Neon",
  red: "Vegas red",
  blue: "Vegas blue",
  gold: "High roller",
  harlequin: "Harlequin",
  flamingo: "Flamingo",
} as const;

/** Each special night brings its own cloth, card backs and decorations. */
export const NIGHTS = {
  christmas: { name: "Christmas", cards: "Christmas jumper", when: "On by itself in December" },
  halloween: { name: "Halloween", cards: "Carved spade", when: "On by itself, last week of October" },
  birthday: { name: "Birthday", cards: "Balloons", when: "Whose birthday is it?" },
} as const;

export type Felt = keyof typeof FELTS;
export type Back = keyof typeof BACKS;
export type Night = keyof typeof NIGHTS;

export type TableLook = {
  /** The everyday choice. Kept through a special night, so it comes back afterwards. */
  felt: Felt;
  back: Back;
  night?: Night;
  /** On a special night, the everyday card backs instead of the night's own. */
  plainCards?: true;
  /** Whose birthday it is: they get the party hat and the gold seat. */
  star?: string;
};

export const DEFAULT_LOOK: TableLook = { felt: "green", back: "neon" };

/** Which cloth to lay: a special night's, or the everyday felt. */
export const clothOf = (look: TableLook): Felt | Night => look.night ?? look.felt;
/** Which card backs to deal. */
export const cardsOf = (look: TableLook): Back | Night => (look.night && !look.plainCards ? look.night : look.back);

/** Picking a felt ends a special night. */
export const withFelt = (look: TableLook, felt: Felt): TableLook => ({ felt, back: look.back });
/** Any card backs go with any cloth, special nights included. */
export const withBack = (look: TableLook, back: Back): TableLook => (look.night ? { ...look, back, plainCards: true } : { ...look, back });
/** Tapping the night that's already on ends it. */
export const withNight = ({ felt, back, night: on }: TableLook, night: Night): TableLook => (on === night ? { felt, back } : { felt, back, night });

export function withNightCards(look: TableLook): TableLook {
  const next = { ...look };
  delete next.plainCards;
  return next;
}

export function withStar(look: TableLook, name: string): TableLook {
  const next = { ...look };
  delete next.star;
  return look.star === name ? next : { ...next, star: name };
}

const oneOf = <T extends object>(names: T, key: unknown): key is keyof T => typeof key === "string" && Object.keys(names).includes(key);

/** Whatever was saved, made safe to use. Null when there's nothing there. */
export function parseTableLook(value: unknown): TableLook | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { felt, back, night, plainCards, star } = value as Record<string, unknown>;
  const look: TableLook = {
    felt: oneOf(FELTS, felt) ? felt : DEFAULT_LOOK.felt,
    back: oneOf(BACKS, back) ? back : DEFAULT_LOOK.back,
  };
  if (!oneOf(NIGHTS, night)) return look;
  look.night = night;
  if (plainCards === true) look.plainCards = true;
  if (night === "birthday" && typeof star === "string" && star && star.length <= 60) look.star = star;
  return look;
}

/**
 * The special night that comes on by itself today, and when its season began.
 * Read in UTC, which is UK time all through December and an hour out at most
 * for Halloween.
 */
export function seasonOn(now: Date): { night: Night; since: number } | null {
  const year = now.getUTCFullYear();
  if (isFestive(now)) return { night: "christmas", since: Date.UTC(now.getUTCMonth() === 0 ? year - 1 : year, 11, 1) };
  if (now.getUTCMonth() === 9 && now.getUTCDate() >= 25) return { night: "halloween", since: Date.UTC(year, 9, 25) };
  return null;
}

/** The last look picked on this phone, and when. */
export type RememberedLook = { look: TableLook; at: number };

/**
 * What a new game starts with: the last look used, plus the season's special
 * night. If the host has already turned that night off this season, it stays off.
 * A birthday never carries over.
 */
export function startingLook(now: Date, remembered: RememberedLook | null): TableLook {
  const { felt, back, night, plainCards } = remembered?.look ?? DEFAULT_LOOK;
  const everyday = { felt, back };
  const season = seasonOn(now);
  if (!season) return everyday;
  const pickedThisSeason = remembered !== null && remembered.at >= season.since;
  if (pickedThisSeason && !night) return everyday;
  if (pickedThisSeason && night === season.night && plainCards) return { ...everyday, night, plainCards };
  return { ...everyday, night: season.night };
}

const STORAGE_KEY = "poker-tracker:table-look";

export function loadRememberedLook(): RememberedLook | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as { look?: unknown; at?: unknown } | null;
    const look = parseTableLook(saved?.look);
    return look && typeof saved?.at === "number" ? { look, at: saved.at } : null;
  } catch {
    return null; // private browsing, or something else's data
  }
}

export function rememberLook(look: TableLook, now = Date.now()): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ look, at: now }));
  } catch {
    // Private browsing: this game still has its own copy.
  }
}
