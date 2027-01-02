import { stackPence, type ChipDenom } from "./chip-count";

// Pure logic for chip-count requests: a player counts chips on their own
// phone and sends the count as a claim; the host independently re-counts
// the same chips and either confirms (applies it for real) or declines
// (nothing applies). See supabase/migrations/20261214_chip_count_requests.sql
// for the table this backs, and LiveGameBoard.tsx / ChipRequestSheet.tsx for
// where this gets used. Kept dependency-free of React/Supabase so it's
// trivially unit-testable.

export type ChipCountRequestKind = "final_count" | "exchange" | "rebuy";
export type ChipCountRequestStatus = "pending" | "confirmed" | "rejected" | "cancelled";

/** denom id -> number of chips. Same shape chip-count.ts uses per player. */
export type ChipCountMap = Record<string, number>;

export type FinalCountClaim = { counts: ChipCountMap };
export type ExchangeClaim = { giving: ChipCountMap; receiving: ChipCountMap };
/** What a rebuy request asks for, in pence. */
export type RebuyClaim = { amount: number };
export type ChipRequestClaim = FinalCountClaim | ExchangeClaim | RebuyClaim;

/** True once at least one chip has a positive count. */
export function hasAnyCount(map: ChipCountMap | undefined): boolean {
  return !!map && Object.values(map).some((n) => Number.isFinite(n) && n > 0);
}

/** Drop zero/absent entries so two maps that differ only by explicit zeros compare equal. */
function normalize(map: ChipCountMap | undefined): ChipCountMap {
  const out: ChipCountMap = {};
  if (!map) return out;
  for (const [id, n] of Object.entries(map)) {
    if (Number.isFinite(n) && n > 0) out[id] = Math.round(n);
  }
  return out;
}

/** Validates a raw denom-count map (e.g. read back from JSON); null if malformed. */
export function parseChipCountMap(value: unknown): ChipCountMap | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: ChipCountMap = {};
  for (const [id, n] of Object.entries(value as Record<string, unknown>)) {
    if (typeof id !== "string" || id.length === 0) return null;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0) return null;
    if (n > 0) out[id] = n;
  }
  return out;
}

/** Validates a `claimed`/`resolved` JSON value against `kind`; null if malformed. */
export function parseClaim(kind: ChipCountRequestKind, value: unknown): ChipRequestClaim | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (kind === "final_count") {
    const counts = parseChipCountMap(v.counts);
    return counts ? { counts } : null;
  }
  if (kind === "rebuy") {
    return typeof v.amount === "number" && Number.isInteger(v.amount) && v.amount > 0 ? { amount: v.amount } : null;
  }
  const giving = parseChipCountMap(v.giving);
  const receiving = parseChipCountMap(v.receiving);
  return giving && receiving ? { giving, receiving } : null;
}

/** Two chip-count maps claim the same physical chips (ignoring explicit zeros). */
export function claimsMatch(a: ChipCountMap | undefined, b: ChipCountMap | undefined): boolean {
  const na = normalize(a);
  const nb = normalize(b);
  const keys = new Set([...Object.keys(na), ...Object.keys(nb)]);
  for (const k of keys) {
    if ((na[k] ?? 0) !== (nb[k] ?? 0)) return false;
  }
  return true;
}

export type ExchangeBalance = {
  givingPence: number;
  receivingPence: number;
  /** Both sides have at least one chip, and their £ values are exactly equal. */
  balanced: boolean;
};

/** Whether a proposed exchange's two sides balance in £ — required before it can be sent. */
export function exchangeBalance(
  set: ChipDenom[],
  giving: ChipCountMap | undefined,
  receiving: ChipCountMap | undefined,
): ExchangeBalance {
  const givingPence = stackPence(set, giving);
  const receivingPence = stackPence(set, receiving);
  return {
    givingPence,
    receivingPence,
    balanced: givingPence === receivingPence && givingPence > 0,
  };
}

/** True when a final-count claim is non-empty and can be sent. */
export function canSubmitFinalCount(counts: ChipCountMap | undefined): boolean {
  return hasAnyCount(counts);
}

/** True when an exchange claim's two sides balance and can be sent. */
export function canSubmitExchange(
  set: ChipDenom[],
  giving: ChipCountMap | undefined,
  receiving: ChipCountMap | undefined,
): boolean {
  return exchangeBalance(set, giving, receiving).balanced;
}

/**
 * Applies a confirmed exchange to a player's running chip breakdown: removes
 * the chips given up, adds the chips received. Net £ value is unchanged by
 * construction (the host only confirms when giving/receiving already
 * balance), so this never touches cashOut. Clamped at 0 per denom as a
 * safety floor — it should never go negative if the running breakdown was
 * accurate, but a stale/missing breakdown must never produce a negative count.
 */
export function applyExchangeToRow(
  row: ChipCountMap | undefined,
  giving: ChipCountMap,
  receiving: ChipCountMap,
): ChipCountMap {
  const next: ChipCountMap = { ...(row ?? {}) };
  for (const [id, n] of Object.entries(giving)) {
    const left = (next[id] ?? 0) - n;
    if (left > 0) next[id] = left;
    else delete next[id];
  }
  for (const [id, n] of Object.entries(receiving)) {
    next[id] = (next[id] ?? 0) + n;
  }
  return next;
}

/**
 * What to give back for these chips: one of each bigger (or smaller) colour in turn, so it isn't all £2s, then
 * change for whatever's left. Can come up short when the colours can't make the amount.
 */
export function suggestSwap(set: ChipDenom[], giving: ChipCountMap, bigger: boolean): ChipCountMap {
  const big = set.filter((d) => d.pence > 0).sort((a, b) => b.pence - a.pence);
  const given = big.filter((d) => giving[d.id] > 0).map((d) => d.pence);
  if (given.length === 0) return {};
  const others = big.filter((d) => !giving[d.id]);
  const way = others.filter((d) => (bigger ? d.pence > Math.min(...given) : d.pence < Math.max(...given)));
  const use = way.length > 0 ? way : others;
  const out: ChipCountMap = {};
  let left = stackPence(set, giving);
  const add = (d: ChipDenom, n: number) => {
    if (n > 0) out[d.id] = (out[d.id] ?? 0) + n;
    left -= n * d.pence;
  };
  const rounds = use.length > 0 ? Math.floor(left / use.reduce((sum, d) => sum + d.pence, 0)) : 0;
  for (const d of use) add(d, rounds);
  for (const d of [...use, ...big]) add(d, Math.floor(left / d.pence));
  return out;
}

/** "4 white, 20 red", in the chip set's own order. Empty map -> "". */
export function describeChipBreakdown(set: ChipDenom[], map: ChipCountMap): string {
  return set
    .filter((d) => (map[d.id] ?? 0) > 0)
    .map((d) => `${map[d.id]} ${d.label.toLowerCase()}`)
    .join(", ");
}

/** The live/history event-log line for a confirmed exchange. */
export function describeExchangeEvent(
  playerName: string,
  set: ChipDenom[],
  giving: ChipCountMap,
  receiving: ChipCountMap,
): string {
  return `${playerName} swapped ${describeChipBreakdown(set, giving)} for ${describeChipBreakdown(set, receiving)}`;
}

/**
 * Whether the host can add the rebuy someone's asked for, and how the table spells
 * their name. Losing everything and going bust is the usual reason to ask, so that's
 * fine; a real cash-out has to be undone first, or their money would be counted twice.
 */
export function rebuyAskFor(
  players: { name: string; cashOut: number | null }[],
  asker: string,
): { name: string; state: "playing" | "bust" | "cashed-out" | "missing" } {
  const key = asker.trim().toLowerCase();
  const player = players.find((p) => p.name.trim().toLowerCase() === key);
  if (!player) return { name: asker, state: "missing" };
  if (player.cashOut === null) return { name: player.name, state: "playing" };
  return { name: player.name, state: player.cashOut === 0 ? "bust" : "cashed-out" };
}

/**
 * The host-only "past miscounts" signal (spec: derived from history, never a
 * separately-maintained counter). `rows` should be every one of a single
 * player's OWN past requests (any game) — typically everything except the
 * one currently being reviewed.
 */
export function countDeclinedRequests(rows: { status: ChipCountRequestStatus }[]): number {
  return rows.filter((r) => r.status === "rejected").length;
}
