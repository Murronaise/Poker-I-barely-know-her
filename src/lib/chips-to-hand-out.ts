// Which chips to give each player for their buy-in. Pure, in whole pence.
//
// Enough small ones to pay the blinds and make change, and the rest in big ones,
// so nobody starts with a tower. The sheet is ChipsToHandOutSheet.tsx.

import type { ChipDenom } from "./chip-count";
import { keyHere } from "@/lib/groups/kept";

/** denom id -> number of chips. */
export type ChipMap = Record<string, number>;

export type HandOut = {
  /** Smallest chip first; colours nobody gets are left out. */
  chips: { denom: ChipDenom; count: number }[];
  /** Part of the buy-in these chips can't make. */
  shortPence: number;
};

const SMALL = 10;
const MIDDLE = 8;

/** The blinds now and the ones they go up to next (the same again if they stay put), in pounds. */
export type HandOutBlinds = { sb: number; next: { sb: number; bb: number } };

/**
 * How many of each chip to start with. Blinds use up small chips, and faster once they go up, so the colour that'll
 * pay them next gets enough for about ten big blinds, and the smallest gets a few more while it still pays them.
 */
function wanted(denoms: ChipDenom[], blinds?: HandOutBlinds): number[] {
  const plain = denoms.map((_, i) => (i < 2 ? SMALL : MIDDLE));
  if (!blinds) return plain;
  const pays = denoms.reduce((best, d, i) => (d.pence <= Math.round(blinds.next.sb * 100) ? i : best), -1);
  return plain.map((n, i) => {
    if (i === pays) return Math.min(20, Math.max(n, Math.ceil((1000 * blinds.next.bb) / denoms[i].pence)));
    return i === 0 && Math.round(blinds.sb * 100) < 2 * denoms[0].pence ? 15 : n;
  });
}

/**
 * The most of `pence` these chips can make with the fewest of them.
 * Counts the money in the largest step every chip divides into.
 */
function fewest(denoms: ChipDenom[], left: number[], pence: number): number[] {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const step = denoms.reduce((g, d) => gcd(g, d.pence), 0);
  const goal = Math.floor(pence / step);
  const best = new Array<number>(goal + 1).fill(Infinity);
  best[0] = 0;
  // used[i][v]: how many of chip i the best way of making v uses.
  const used = denoms.map((d, i) => {
    const size = d.pence / step;
    const from = best.slice();
    const count = new Array<number>(goal + 1).fill(0);
    for (let v = size; v <= goal; v++) {
      const most = Math.min(left[i], Math.floor(v / size));
      for (let n = 1; n <= most; n++) {
        const total = from[v - n * size] + n;
        if (total < best[v]) {
          best[v] = total;
          count[v] = n;
        }
      }
    }
    return count;
  });
  let v = goal;
  while (best[v] === Infinity) v--;
  const out = denoms.map(() => 0);
  for (let i = denoms.length - 1; i >= 0; i--) {
    out[i] = used[i][v];
    v -= out[i] * (denoms[i].pence / step);
  }
  return out;
}

/**
 * `owned` is how many of each chip there are altogether; a colour left out is
 * taken as plenty. Everyone gets the same, so each can have an equal share.
 * Without `blinds` it goes by the buy-in alone.
 */
export function chipsToHandOut(set: ChipDenom[], buyInPence: number, players: number, owned: ChipMap = {}, blinds?: HandOutBlinds): HandOut {
  const denoms = set.filter((d) => d.pence > 0 && d.pence <= buyInPence).sort((a, b) => a.pence - b.pence);
  if (!Number.isFinite(buyInPence) || buyInPence <= 0 || denoms.length === 0) {
    return { chips: [], shortPence: Math.max(0, buyInPence || 0) };
  }
  // Nobody hands out thousands of one chip, and it keeps the working-out quick.
  const most = denoms.map((d) =>
    Math.min(500, d.id in owned ? Math.floor(owned[d.id] / Math.max(1, players)) : 500),
  );

  // Small change first, never spending more than half of what's left on one colour.
  const start = wanted(denoms, blinds);
  let left = buyInPence;
  const base = denoms.map((d, i) => {
    if (i === denoms.length - 1) return 0;
    const n = Math.min(most[i], start[i], Math.floor(left / 2 / d.pence));
    left -= n * d.pence;
    return n;
  });
  const rest = fewest(denoms, most.map((m, i) => m - base[i]), left);
  let counts = base.map((n, i) => n + rest[i]);
  const worth = (c: number[]) => c.reduce((s, n, i) => s + n * denoms[i].pence, 0);
  // The small change can get in the way of an exact total. If so, go without it.
  if (worth(counts) < buyInPence) {
    const plain = fewest(denoms, most, buyInPence);
    if (worth(plain) > worth(counts)) counts = plain;
  }
  return {
    chips: denoms.map((denom, i) => ({ denom, count: counts[i] })).filter((c) => c.count > 0),
    shortPence: buyInPence - worth(counts),
  };
}

const OWNED_KEY = "poker-tracker:chipsOwned";

/** How many of each chip this device was told there are. */
export function loadChipsOwned(): ChipMap {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(keyHere(OWNED_KEY)) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter((e): e is [string, number] => Number.isInteger(e[1]) && (e[1] as number) >= 0),
    );
  } catch {
    return {};
  }
}

export function rememberChipsOwned(owned: ChipMap): void {
  try {
    localStorage.setItem(keyHere(OWNED_KEY), JSON.stringify(owned));
  } catch {
    // Private mode: it still works until the sheet's closed.
  }
}
