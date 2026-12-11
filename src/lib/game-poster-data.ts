// Data for the results poster (/api/share/game-poster/<id>).
//
// Money model is host-collects-all: every loser pays the host, and the host
// pays the winners once MORE THAN HALF of the losers have paid.
//
// Nets are the same "combined" figure the ledger (ledger.ts) and the
// Pay-winners screen (admin/payouts) settle on: poker net minus the player's
// food share (the food payer doesn't pay themselves). The poster itself only
// draws the winners and never reads paid status; the loser / paid fields are
// kept for callers that want them.
//
// "Paid" comes from game_settlements (one row per ticked player, player_key =
// lower-cased name). For a loser a row means "paid the host"; for a winner it
// means "the host has paid them out". The host is the hub: they can appear
// as a winner, but never as a loser or break-even, and never in the count.

import type { HistoricalGame } from "./historical-games";
import { ADMIN_PLAYER, FOOD_PAYER } from "./local-store";

export type PosterPlayer = {
  name: string;
  /** Combined net in pounds (poker − food share). */
  net: number;
  /** Settlement row exists for this game. */
  paid: boolean;
  /** The host (ADMIN_PLAYER): never pays or gets paid. */
  host: boolean;
};

export type PosterResult = {
  winners: PosterPlayer[]; // biggest win first
  /** Players who owe the host, biggest loss first (never the host). */
  losers: PosterPlayer[];
  /** Broke even (never the host). */
  evens: PosterPlayer[];
  /** losers.length. */
  owing: number;
  paidCount: number;
  /** Losers that must have paid before winners get paid: more than half. */
  threshold: number;
  reached: boolean;
};

/** Strict majority of n: floor(n/2) + 1 (1 of 1, 2 of 3, 3 of 4, 3 of 5). */
export function majorityOf(n: number): number {
  return n <= 0 ? 0 : Math.floor(n / 2) + 1;
}

export function computePosterResult(
  game: HistoricalGame,
  settledKeys: ReadonlySet<string>,
): PosterResult {
  const admin = ADMIN_PLAYER.toLowerCase();
  const foodPayer = FOOD_PAYER.toLowerCase();
  const all: PosterPlayer[] = game.players.map((p) => {
    const key = p.name.toLowerCase();
    const net = p.cashOut - p.buyIn - (key === foodPayer ? 0 : p.food);
    return {
      name: p.name,
      net: Math.round(net * 100) / 100,
      paid: settledKeys.has(key),
      host: key === admin,
    };
  });
  const winners = all
    .filter((p) => p.net > 0.005)
    .sort((a, b) => b.net - a.net);
  const losers = all
    .filter((p) => !p.host && p.net < -0.005)
    .sort((a, b) => a.net - b.net);
  const evens = all.filter((p) => !p.host && Math.abs(p.net) <= 0.005);
  const paidCount = losers.filter((p) => p.paid).length;
  const threshold = majorityOf(losers.length);
  return {
    winners,
    losers,
    evens,
    owing: losers.length,
    paidCount,
    threshold,
    reached: paidCount >= threshold,
  };
}

/**
 * Sample state for ?demo=1: 3 winners, 5 losers (2 paid), host broke even.
 * `big` (?demo=big): 12 players with a long name, to check the layout copes.
 */
export function demoGame(big = false): {
  game: HistoricalGame;
  settled: Set<string>;
} {
  const p = (name: string, net: number, food = 0) => ({
    name,
    buyIn: 40,
    cashOut: 40 + net + food,
    food,
    avatar_url: null,
  });
  const game = {
    id: "demo",
    date: "5 Dec 2026",
    playedAt: "2026-12-05T20:00:00Z",
    duration: "4h 30m",
    blinds: "10p/20p",
    totalPot: 360,
    location: "Toby's House",
    players: big
      ? [
          p("Kai", 71.2),
          p("Connor", 38.1),
          p("Maximilian-Alexander", 24.6),
          p("Jake", 12.5),
          p("Toby", 0),
          p("Tony", -45),
          p("Tristan", -32.5),
          p("Harry", -20),
          p("Liam", -18.3),
          p("Ben", -14.2),
          p("Christopherson", -9.9),
          p("Sam", -6.5),
        ]
      : [
          p("Kai", 62.4),
          p("Connor", 38.1),
          p("Jake", 21.5),
          p("Toby", 0),
          p("Tony", -45),
          p("Tristan", -32.5),
          p("Harry", -20),
          p("Liam", -18.3),
          p("Ben", -6.2),
        ],
  } as unknown as HistoricalGame;
  return {
    game,
    settled: new Set(
      big ? ["tony", "harry", "sam", "connor"] : ["tony", "harry"],
    ),
  };
}
