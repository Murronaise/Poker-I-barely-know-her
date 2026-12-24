// What each group decides for itself: who holds the money, where they play,
// which money they play with and which nights. Anything a group hasn't chosen
// is the way Toby's group has always had it.
//
// `settingsHere()` works anywhere, for the group the page or action is about:
//   - on a phone, by the address (GroupSettings.tsx hands them over)
//   - drawing a page on the server, by React's own per-request memory
//   - in a server action, by requireMember() or withGroup() (now.ts)
// The names below it (bankerHere, venueHere…) are what other files should use.
//
// Never read one while a file is loading, only when it's needed: it'd be stuck
// on whichever group came first.

import * as React from "react";
import { codeHere } from "./here";
import { isColour, isEmblem, type Colour, type Emblem } from "./look";

export const CURRENCIES = {
  GBP: { symbol: "£", name: "Pounds", one: "pound", many: "pounds", small: "pence" },
  EUR: { symbol: "€", name: "Euros", one: "euro", many: "euros", small: "cents" },
  USD: { symbol: "$", name: "US dollars", one: "dollar", many: "dollars", small: "cents" },
  CAD: { symbol: "$", name: "Canadian dollars", one: "dollar", many: "dollars", small: "cents" },
  AUD: { symbol: "$", name: "Australian dollars", one: "dollar", many: "dollars", small: "cents" },
  NZD: { symbol: "$", name: "New Zealand dollars", one: "dollar", many: "dollars", small: "cents" },
  ZAR: { symbol: "R", name: "South African rand", one: "rand", many: "rand", small: "cents" },
  INR: { symbol: "₹", name: "Indian rupees", one: "rupee", many: "rupees", small: "paise" },
} as const;
export type CurrencyCode = keyof typeof CURRENCIES;

export const HOLIDAYS = {
  scotland: "Scotland",
  "england-and-wales": "England and Wales",
  "northern-ireland": "Northern Ireland",
  none: "None",
} as const;
export type HolidayPlace = keyof typeof HOLIDAYS;

/** Which weeks of the month they play. */
export type Weeks = "first-last" | "every";

/** What's kept on the group. Everything's optional: a gap means the usual. */
export type SavedSettings = {
  /** Members' ids: names can change. */
  banker?: string;
  foodPayer?: string;
  venue?: string;
  currency?: CurrencyCode;
  holidays?: HolidayPlace;
  /** 0 is Sunday. */
  days?: number[];
  weeks?: Weeks;
  buyIn?: number;
  smallBlind?: number;
  bigBlind?: number;
};

export type GroupSettings = {
  /** Who to ask, in the words. */
  host: string;
  /** Holds the money: everybody pays them or is paid by them. */
  banker: string;
  foodPayer: string;
  venue: string;
  currency: CurrencyCode;
  holidays: HolidayPlace;
  days: number[];
  weeks: Weeks;
  buyIn: number;
  smallBlind: number;
  bigBlind: number;
};

export const VENUE_MAX = 60;
export const BUY_IN_MAX = 1000;
const FRIDAY = 5, SATURDAY = 6;

const amount = (v: unknown, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const has = <T extends object>(o: T, k: unknown): k is keyof T => typeof k === "string" && Object.hasOwn(o, k);

/** Whatever's kept, with anything that doesn't make sense left out. */
export function readSettings(raw: unknown): SavedSettings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: SavedSettings = {};
  if (typeof s.banker === "string") out.banker = s.banker;
  if (typeof s.foodPayer === "string") out.foodPayer = s.foodPayer;
  if (typeof s.venue === "string" && s.venue.trim()) out.venue = s.venue.trim().slice(0, VENUE_MAX);
  if (has(CURRENCIES, s.currency)) out.currency = s.currency;
  if (has(HOLIDAYS, s.holidays)) out.holidays = s.holidays;
  if (Array.isArray(s.days)) {
    const days = [...new Set(s.days)].filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6).sort();
    if (days.length > 0) out.days = days;
  }
  if (s.weeks === "first-last" || s.weeks === "every") out.weeks = s.weeks;
  if (amount(s.buyIn, BUY_IN_MAX)) out.buyIn = s.buyIn;
  // The two go together, and the big one's never the smaller.
  if (amount(s.smallBlind, BUY_IN_MAX) && amount(s.bigBlind, BUY_IN_MAX) && s.smallBlind > 0 && s.bigBlind >= s.smallBlind) {
    out.smallBlind = s.smallBlind;
    out.bigBlind = s.bigBlind;
  }
  return out;
}

export const GROUP_NAME_MAX = 40;

/** One change to a group's settings. Only what's been changed is sent. */
export type SettingsChange = SavedSettings & { name?: string; open?: boolean; colour?: Colour; emblem?: Emblem };

const WRONG: Record<keyof SavedSettings, string> = {
  banker: "Pick who holds the money.",
  foodPayer: "Pick who pays for the food.",
  venue: "Type where you play.",
  currency: "Pick a currency from the list.",
  holidays: "Pick your bank holidays from the list.",
  days: "Pick at least one day.",
  weeks: "Pick how often you play.",
  buyIn: "The buy-in needs to be more than nothing, and no more than 1,000.",
  smallBlind: "The big blind can't be smaller than the small one, and neither can be nothing.",
  bigBlind: "The big blind can't be smaller than the small one, and neither can be nothing.",
};

/** What somebody's asked to change, or what's wrong with it. The page and the server both use it. */
export function checkChange(raw: unknown): { change: SettingsChange; wrong?: undefined } | { wrong: string } {
  const asked = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const change: SettingsChange = readSettings(asked);
  for (const key of Object.keys(WRONG) as (keyof SavedSettings)[]) {
    if (asked[key] !== undefined && change[key] === undefined) return { wrong: WRONG[key] };
  }
  if (change.buyIn === 0) return { wrong: WRONG.buyIn };
  if (asked.name !== undefined) {
    const name = typeof asked.name === "string" ? asked.name.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > GROUP_NAME_MAX) return { wrong: `Give the group a name, up to ${GROUP_NAME_MAX} letters.` };
    change.name = name;
  }
  if (asked.open !== undefined) {
    if (typeof asked.open !== "boolean") return { wrong: "Pick who can look." };
    change.open = asked.open;
  }
  if (asked.colour !== undefined) {
    if (!isColour(asked.colour)) return { wrong: "Pick a colour from the list." };
    change.colour = asked.colour;
  }
  if (asked.emblem !== undefined) {
    if (!isEmblem(asked.emblem)) return { wrong: "Pick an emblem from the list." };
    change.emblem = asked.emblem;
  }
  return { change };
}

export type SettingsMember = { id: string; display_name: string; role: string };

export function settingsFrom(raw: unknown, members: readonly SettingsMember[]): GroupSettings {
  const saved = readSettings(raw);
  const named = (id: string | undefined) => members.find((m) => m.id === id)?.display_name;
  const host = members.find((m) => m.role === "host")?.display_name ?? THE_USUAL.host;
  const banker = named(saved.banker) ?? host;
  return {
    host,
    banker,
    foodPayer: named(saved.foodPayer) ?? banker,
    venue: saved.venue ?? `${host}'s House`,
    currency: saved.currency ?? THE_USUAL.currency,
    holidays: saved.holidays ?? THE_USUAL.holidays,
    days: saved.days ?? THE_USUAL.days,
    weeks: saved.weeks ?? THE_USUAL.weeks,
    buyIn: saved.buyIn ?? THE_USUAL.buyIn,
    smallBlind: saved.smallBlind ?? THE_USUAL.smallBlind,
    bigBlind: saved.bigBlind ?? THE_USUAL.bigBlind,
  };
}

/** Toby's group, as it was before any of this could be changed. */
export const THE_USUAL: GroupSettings = {
  host: "Toby",
  banker: "Toby",
  foodPayer: "Toby",
  venue: "Toby's House",
  currency: "GBP",
  holidays: "scotland",
  days: [FRIDAY, SATURDAY],
  weeks: "first-last",
  buyIn: 25,
  smallBlind: 0.1,
  bigBlind: 0.2,
};

// ---- Whose page is this? ----------------------------------------------------

const onPhone = new Map<string | null, GroupSettings>();
/** A TV has no group in its address, so its page says. */
let wholePage: GroupSettings | null = null;

export function settingsAre(code: string | null | "this page", settings: GroupSettings): void {
  if (code === "this page") wholePage = settings;
  else onPhone.set(code, settings);
}

// Server pages can't make one of these, and don't need it.
export const SettingsContext = React.createContext ? React.createContext<GroupSettings | null>(null) : null;
let handedDown = false;
/** GroupSettings.tsx has drawn, so there's something to read. */
export const settingsHandedDown = () => void (handedDown = true);

const perRequest: (() => { settings?: GroupSettings }) | null = typeof window === "undefined" && React.cache ? React.cache(() => ({})) : null;
/** For the rest of this page (page.ts and settings-db.ts do it). */
export function drawWith(settings: GroupSettings): void {
  if (perRequest) perRequest().settings = settings;
}

/** now.ts puts its reader here: a phone can't have the server's module. */
type Now = { __groupSettingsNow?: () => GroupSettings | undefined };

const readContext = React.use;

export function settingsHere(): GroupSettings {
  if (typeof window !== "undefined") {
    if (wholePage) return wholePage;
    return (onPhone.size > 0 && (onPhone.get(codeHere()) ?? onPhone.get(null))) || THE_USUAL;
  }
  const action = (globalThis as Now).__groupSettingsNow?.();
  if (action) return action;
  const page = perRequest?.().settings;
  if (page) return page;
  if (SettingsContext && handedDown) {
    try {
      return readContext(SettingsContext) ?? THE_USUAL;
    } catch {
      // Not while drawing.
    }
  }
  return THE_USUAL;
}

/** Everybody settles up with them. */
export const bankerHere = () => settingsHere().banker;
export const foodPayerHere = () => settingsHere().foodPayer;
export const hostHere = () => settingsHere().host;
export const venueHere = () => settingsHere().venue;
/** "£" */
export const symbolHere = () => CURRENCIES[settingsHere().currency].symbol;
/** Any symbol the app can show, at the front of something typed or kept. */
export const ANY_SYMBOL = /^(?:[£€$₹]|R(?=\s*[\d.]))\s*/;
