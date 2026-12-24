import { formatMoneyPence } from "./money";
import { keyHere } from "@/lib/groups/kept";

// Chip counting at cash-out. The host enters each player's chips by colour
// and the £ cash-out is worked out from the game's chip values. The chip set
// and the counts live in the live-game snapshot (`LiveGameSnapshot.chips`),
// so they survive a reload; the last chip set used is also remembered on
// this device as the default for the next game.
//
// All money maths is in whole pence so 0.10 + 0.20 never becomes 0.30000004.

export type ChipDenom = {
  /** Stable id; counts are keyed by it so renaming a colour keeps them. */
  id: string;
  /** Shown to the host, e.g. "Red". */
  label: string;
  /** CSS colour for the chip swatch. */
  color: string;
  /** Value of one chip in pence. */
  pence: number;
};

export type ChipCountState = {
  set: ChipDenom[];
  /** player name -> denom id -> number of chips. */
  counts: Record<string, Record<string, number>>;
};

/** Colours the host can pick from when adding or recolouring a chip. */
export const CHIP_COLOURS: { label: string; color: string }[] = [
  { label: "White", color: "#F4F4F5" },
  { label: "Red", color: "#EF4444" },
  { label: "Blue", color: "#3B82F6" },
  { label: "Green", color: "#22C55E" },
  { label: "Black", color: "#27272A" },
  { label: "Yellow", color: "#FACC15" },
  { label: "Purple", color: "#A855F7" },
  { label: "Orange", color: "#F97316" },
  { label: "Pink", color: "#EC4899" },
  { label: "Grey", color: "#9CA3AF" },
];

// Suits the group's usual 10p / 20p blinds and £25 buy-in.
export const DEFAULT_CHIP_SET: ChipDenom[] = [
  { id: "white", label: "White", color: "#F4F4F5", pence: 10 },
  { id: "red", label: "Red", color: "#EF4444", pence: 20 },
  { id: "green", label: "Green", color: "#22C55E", pence: 50 },
  { id: "blue", label: "Blue", color: "#3B82F6", pence: 100 },
  { id: "black", label: "Black", color: "#27272A", pence: 200 },
];

const STORAGE_KEY = "poker-tracker:chipSet";

export const toPence = (pounds: number) => Math.round(pounds * 100);
export const fromPence = (pence: number) => Math.round(pence) / 100;
export const formatPence = (pence: number) => formatMoneyPence(pence);

export function newDenomId(): string {
  return `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

function parseDenom(value: unknown): ChipDenom | null {
  if (!value || typeof value !== "object") return null;
  const d = value as Partial<ChipDenom>;
  if (
    typeof d.id !== "string" ||
    !d.id ||
    typeof d.label !== "string" ||
    typeof d.color !== "string" ||
    typeof d.pence !== "number" ||
    !Number.isFinite(d.pence) ||
    d.pence < 0
  ) {
    return null;
  }
  return { id: d.id, label: d.label, color: d.color, pence: Math.round(d.pence) };
}

export function parseChipSet(value: unknown): ChipDenom[] | null {
  if (!Array.isArray(value)) return null;
  const set = value.map(parseDenom);
  if (set.length === 0 || set.some((d) => d === null)) return null;
  const ids = new Set(set.map((d) => d!.id));
  if (ids.size !== set.length) return null;
  return set as ChipDenom[];
}

/** Validates chip counts read back from storage; null if malformed. */
export function parseChipCountState(value: unknown): ChipCountState | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<ChipCountState>;
  const set = parseChipSet(v.set);
  if (!set) return null;
  const counts: ChipCountState["counts"] = {};
  if (v.counts && typeof v.counts === "object") {
    for (const [name, row] of Object.entries(v.counts)) {
      if (!row || typeof row !== "object") continue;
      const clean: Record<string, number> = {};
      for (const [id, n] of Object.entries(row as Record<string, unknown>)) {
        if (typeof n === "number" && Number.isInteger(n) && n >= 0) clean[id] = n;
      }
      counts[name] = clean;
    }
  }
  return { set, counts };
}

/** Whether this device has a chip set of its own yet. */
export function hasRememberedChipSet(): boolean {
  try {
    return localStorage.getItem(keyHere(STORAGE_KEY)) !== null;
  } catch {
    return false;
  }
}

/** The chip set this device used last, or the defaults. */
export function loadRememberedChipSet(): ChipDenom[] {
  if (typeof window === "undefined") return DEFAULT_CHIP_SET;
  try {
    const raw = localStorage.getItem(keyHere(STORAGE_KEY));
    if (!raw) return DEFAULT_CHIP_SET;
    return parseChipSet(JSON.parse(raw)) ?? DEFAULT_CHIP_SET;
  } catch {
    return DEFAULT_CHIP_SET;
  }
}

export function rememberChipSet(set: ChipDenom[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(keyHere(STORAGE_KEY), JSON.stringify(set));
  } catch {
    // Private mode / quota: the game still has its own copy.
  }
}

/** True when the player has at least one chip count entered. */
export function hasCounts(row: Record<string, number> | undefined): boolean {
  return !!row && Object.keys(row).length > 0;
}

/** A player's chips in pence under `set` (counts for removed chips ignored). */
export function stackPence(set: ChipDenom[], row: Record<string, number> | undefined): number {
  if (!row) return 0;
  return set.reduce((sum, d) => sum + d.pence * (row[d.id] ?? 0), 0);
}

/** What a counted stack is worth in £, or null before anything's been counted. */
export function cashOutFor(set: ChipDenom[], row: Record<string, number> | undefined): number | null {
  return hasCounts(row) ? stackPence(set, row) / 100 : null;
}

/** New chip values: counts for a removed chip go with it, and everyone counted is re-priced. */
export function repriceCounts(
  state: ChipCountState,
  set: ChipDenom[],
): { state: ChipCountState; cashOuts: Record<string, number | null> } {
  const ids = new Set(set.map((d) => d.id));
  const counts: ChipCountState["counts"] = {};
  const cashOuts: Record<string, number | null> = {};
  for (const [name, row] of Object.entries(state.counts)) {
    const kept = Object.fromEntries(Object.entries(row).filter(([id]) => ids.has(id)));
    if (hasCounts(kept)) counts[name] = kept;
    cashOuts[name] = cashOutFor(set, kept);
  }
  return { state: { set, counts }, cashOuts };
}
