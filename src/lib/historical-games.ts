import type { SavedTournament } from "./tournament";

export type HistoricalPlayer = {
  name: string;
  buyIn: number;
  cashOut: number;
  food: number;
  /** True for a one-night guest (no account, no lifetime stats). Only ever set
   * on entries of `HistoricalGame.guests`, or after `withGuests()` merges them
   * back in for a single game's own screens. See src/lib/guests.ts. */
  guest?: boolean;
};

export type HistoricalGame = {
  id: string;
  /** Display date. Games served by game-store are normalised to "1 May 2026". */
  date: string;
  /**
   * ISO date or timestamp the game was played; the value to sort and group
   * by (never the display `date`). game-store fills it in for every game it
   * serves — from `games.played_at` when the row source provides it,
   * otherwise from the display date or a date-shaped id.
   */
  playedAt?: string;
  /** Display duration. Games served by game-store are normalised to "4h 00m". */
  duration: string;
  blinds: string;
  totalPot: number;
  location: string;
  /**
   * The registered players only. Every lifetime screen (leaderboards, stats,
   * profiles, balances...) iterates this, so one-night guests are left out of
   * them by default. Screens about THIS game alone merge guests back in with
   * `withGuests()` (src/lib/guests.ts).
   */
  players: HistoricalPlayer[];
  /** One-night guests who played this game (M1). Absent/empty for most games. */
  guests?: HistoricalPlayer[];
  /** Set when a chip mismatch was auto-balanced evenly before finalizing
   * (positive = over the pot, negative = short). Absent/null/0 means no
   * auto-balance was needed — buy-ins and cash-outs already matched. */
  chipDiscrepancyPence?: number | null;
  /** Who finished where, when the night was a tournament. */
  tournament?: SavedTournament;
};

// Real session history. Order = most recent first.
// Durations and blind levels are estimates — those weren't logged at the time.
//
// These rows are mirrored into the `games` / `game_players` tables by
// supabase/migrations/seed_historical_games.sql (same ids). Once that
// migration is applied, the DB copies win by id in game-store.ts and this
// array is only a fallback for when Supabase is unreachable.
export const historicalGames: HistoricalGame[] = [
  {
    id: "2026-05-01",
    date: "1 May 2026",
    duration: "4h 00m",
    blinds: "£0.25 / £0.50",
    totalPot: 250,
    location: "Toby's House",
    players: [
      { name: "Connor", buyIn: 25, cashOut: 38.5, food: 0 },
      { name: "Harry", buyIn: 50, cashOut: 7.7, food: 13.55 },
      { name: "Jake", buyIn: 25, cashOut: 81.5, food: 11.8 },
      { name: "Kai", buyIn: 25, cashOut: 20.5, food: 11.8 },
      { name: "Tony", buyIn: 25, cashOut: 67.5, food: 11.8 },
      { name: "Tristan", buyIn: 75, cashOut: 0, food: 11.8 },
      { name: "Toby", buyIn: 25, cashOut: 34.3, food: 11.8 },
    ],
  },
  {
    id: "2026-03-27",
    date: "27 Mar 2026",
    duration: "2h 30m",
    blinds: "£0.10 / £0.20",
    totalPot: 160,
    location: "Toby's House",
    players: [
      { name: "Connor", buyIn: 20, cashOut: 34.3, food: 0 },
      { name: "Harry", buyIn: 40, cashOut: 23.5, food: 0 },
      { name: "Kai", buyIn: 20, cashOut: 23.2, food: 0 },
      { name: "Tristan", buyIn: 40, cashOut: 41.5, food: 0 },
      { name: "Toby", buyIn: 40, cashOut: 37.5, food: 0 },
    ],
  },
  {
    id: "2026-03-01",
    date: "1 Mar 2026",
    duration: "2h 00m",
    blinds: "£0.10 / £0.20",
    totalPot: 100,
    location: "Toby's House",
    players: [
      { name: "Liam", buyIn: 20, cashOut: 22, food: 0 },
      { name: "Kai", buyIn: 40, cashOut: 5.5, food: 0 },
      { name: "Tristan", buyIn: 20, cashOut: 44.4, food: 0 },
      { name: "Toby", buyIn: 20, cashOut: 28.1, food: 0 },
    ],
  },
  {
    // Real, settled session from 2020, confirmed by the host: the group has
    // played since then, but earlier games that didn't tally were dropped, so
    // this is the only pre-2026 game kept. The date is correct; don't "fix" it.
    // The id is referenced by game_settlements.
    id: "2020-12-31",
    date: "31 Dec 2020",
    duration: "2h 30m",
    blinds: "£0.10 / £0.20",
    totalPot: 105,
    location: "Toby's House",
    players: [
      { name: "Harry", buyIn: 15, cashOut: 21.35, food: 3.07 },
      { name: "Jake", buyIn: 25, cashOut: 25.15, food: 37.15 },
      { name: "Kai", buyIn: 15, cashOut: 18.5, food: 28.86 },
      { name: "Tristan", buyIn: 35, cashOut: 8.7, food: 8.07 },
      { name: "Toby", buyIn: 15, cashOut: 31.3, food: 24.9 },
    ],
  },
];

export const getHistoricalGame = (id: string): HistoricalGame | undefined =>
  historicalGames.find((g) => g.id === id);
