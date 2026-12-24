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
  /** Written on the night once the group has picked somebody else since: use night-money.ts, not these. */
  banker?: string;
  foodPayer?: string;
  /** Who finished where, when the night was a tournament. */
  tournament?: SavedTournament;
};
