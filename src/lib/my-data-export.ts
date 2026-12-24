// Self-service "Download my data" (roadmap Q3).
//
// Produces one CSV of the signed-in player's OWN history: one row per game
// they played, with their buy-in / cash-out / food, the balance that game
// left them with, and whether that balance has been paid. It is the player-
// scoped sibling of the admin "Export everything" backup
// (src/lib/export-everything.ts) and reuses its pieces where it can:
//   - csvField (CSV escaping) from export-everything.ts
//   - fetchEffectiveGamesOrThrow — the same games list the History page shows
//     (built-in seed games + saved games, minus deleted ones)
//   - computeLedger from ledger.ts — the same balance rules the Balance card
//     and Pay-winners screen use, so the numbers here match the app
//
// Scoping: the caller's own roster names (player name + admin-set aliases,
// via accountPlayerKeys) are the ONLY filter. The API route
// (src/app/api/account/export/route.ts) takes no input from the request, so
// nobody can ask for another player's rows. This module is pure apart from
// the one paginated settlements read below.

import { symbolHere } from "@/lib/groups/settings";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeLedger } from "@/lib/ledger";
import { gameDateKey } from "@/lib/format";
import type { HistoricalGame } from "@/lib/historical-games";
import { nightsInOrder, placings, pointsNightDate, type PointsNight } from "@/lib/points-night";
import { csvField } from "@/lib/export-everything";

/** One `game_settlements` row, as read for the signed-in player. */
export type MyPaymentRecord = {
  game_id: string;
  player_key: string;
  settled_at: string;
  settled_amount_pence: number | null;
};

export const myDataHeaders = () => [
  "Game date",
  "Location",
  "Blinds",
  `Buy-in (${symbolHere()})`,
  `Cash-out (${symbolHere()})`,
  `Food (${symbolHere()})`,
  `Poker result (${symbolHere()})`,
  `Balance after food (${symbolHere()}) - minus means you owe`,
  "Payment status",
  "Marked paid on",
  `Amount when marked paid (${symbolHere()})`,
];

/** Added on the end once they've played a points night. */
export const POINTS_HEADERS = ["Finished", "Points"] as const;

/** Plain `YYYY-MM-DD` for a game, falling back to the display date. */
const gameDay = (game: HistoricalGame): string => gameDateKey(game.playedAt ?? game.date) || game.date;

/** Pence → a pounds string with two decimals, e.g. 1350 → "13.50". */
function pounds(pence: number): string {
  return (pence / 100).toFixed(2);
}

/** Newest first, matching the History page. */
function newestFirst(a: HistoricalGame, b: HistoricalGame): number {
  const ta = Date.parse(a.playedAt ?? a.date) || 0;
  const tb = Date.parse(b.playedAt ?? b.date) || 0;
  return tb - ta;
}

/**
 * Pure: builds the CSV text for one player. `keys` are the lower-cased roster
 * names that belong to this account; only games they played appear, and only
 * their own rows are read out of each game. Header-only when there's no
 * history, so the file always opens with the right columns.
 */
export function buildMyDataCsv(input: {
  games: readonly HistoricalGame[];
  keys: readonly string[];
  payments: readonly MyPaymentRecord[];
  pointsNights?: readonly PointsNight[];
}): string {
  const keySet = new Set(input.keys.map((k) => k.trim().toLowerCase()).filter(Boolean));
  const isMine = (name: string) => keySet.has(name.toLowerCase());

  const mine = input.games
    .filter((g) => g.players.some((p) => isMine(p.name)))
    .sort(newestFirst);

  // Guests aren't players, even one with the same name.
  const myPoints = (input.pointsNights ?? []).filter((n) => n.players.some((p) => !p.guest && isMine(p.name)));

  // Balance per game, using the same rules as the app's ledger. Passing an
  // empty settlements map keeps every game in the result, paid or not; paid
  // status is read separately below.
  const ledger = computeLedger(mine, new Map());
  const balanceByGame = new Map<string, number>();
  keySet.forEach((key) => {
    ledger.get(key)?.unsettled.forEach((s) => {
      balanceByGame.set(s.gameId, (balanceByGame.get(s.gameId) ?? 0) + s.pence);
    });
  });

  // If a payment row exists for more than one of this account's names in the
  // same game, the most recent one wins.
  const paymentByGame = new Map<string, MyPaymentRecord>();
  [...input.payments]
    .filter((p) => keySet.has(p.player_key.toLowerCase()))
    .sort((a, b) => a.settled_at.localeCompare(b.settled_at))
    .forEach((p) => paymentByGame.set(p.game_id, p));

  const headers = myPoints.length > 0 ? [...myDataHeaders(), ...POINTS_HEADERS] : myDataHeaders();
  const lines: string[] = [headers.map((h) => csvField(h)).join(",")];
  // Money nights stop short of the points columns, so they're filled in blank.
  const write = (row: string[]) => lines.push(headers.map((_, i) => csvField(row[i] ?? "")).join(","));

  for (const row of nightsInOrder(mine, myPoints)) {
    if ("night" in row) {
      const { night } = row;
      const me = placings(night.players, night.startingChips).find((p) => !p.guest && isMine(p.name))!;
      write([
        pointsNightDate(night), night.location, "", "", "", "", "", "", "Points night, no money", "", "",
        `${me.place} of ${night.players.length}`, String(me.points ?? ""),
      ]);
      continue;
    }
    const { game } = row;
    // Sum this account's own rows in the game (normally just one).
    let buyIn = 0;
    let cashOut = 0;
    let food = 0;
    for (const p of game.players) {
      if (!isMine(p.name)) continue;
      buyIn += p.buyIn;
      cashOut += p.cashOut;
      food += p.food;
    }

    const balance = balanceByGame.get(game.id) ?? 0;
    const payment = paymentByGame.get(game.id);

    let status: string;
    if (payment) status = "Paid";
    else if (balance < 0) status = "Not paid yet - you owe";
    else if (balance > 0) status = "Not paid yet - owed to you";
    else status = "Nothing to pay";

    write([
      gameDay(game),
      game.location,
      game.blinds,
      buyIn.toFixed(2),
      cashOut.toFixed(2),
      food.toFixed(2),
      (cashOut - buyIn).toFixed(2),
      pounds(balance),
      status,
      payment ? gameDateKey(new Date(payment.settled_at)) : "",
      payment && payment.settled_amount_pence !== null ? pounds(payment.settled_amount_pence) : "",
    ]);
  }

  return lines.join("\r\n") + "\r\n";
}

/**
 * Reads every `game_settlements` row for the given roster names, paging past
 * PostgREST's row cap the same way export-everything.ts does. Uses the
 * caller's own session client, so RLS applies on top of the name filter.
 */
export async function fetchMyPaymentRecords(
  sb: SupabaseClient,
  keys: readonly string[],
): Promise<MyPaymentRecord[]> {
  if (keys.length === 0) return [];
  const PAGE_SIZE = 1000;
  const out: MyPaymentRecord[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await sb
      .from("game_settlements")
      .select("game_id, player_key, settled_at, settled_amount_pence")
      .in("player_key", [...keys])
      .order("game_id", { ascending: true })
      .order("player_key", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`fetching payments: ${error.message}`);
    const rows = (data ?? []) as MyPaymentRecord[];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return out;
}

/** e.g. `my-poker-data-2026-12-15.csv` — today's date, no player name. */
export function myDataFileName(now: Date = new Date()): string {
  return `my-poker-data-${now.toISOString().slice(0, 10)}.csv`;
}
