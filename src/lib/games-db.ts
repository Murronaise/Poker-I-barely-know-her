// Supabase-backed finalized-game persistence. Companion to the hardcoded
// `historical-games.ts` seed array — finalized live sessions land here, and
// the games index / detail pages merge both sources at read time.
//
// Reads work with either the SSR or browser client (anon key, RLS allows
// SELECT for everyone). Writes go through the browser client so the admin's
// auth cookie travels with the request — RLS rejects non-admins.

import { parseSavedTournament, type SavedTournament } from "./tournament";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";
import {
  formatDuration,
  formatGameDate,
  gameDateKey,
  londonWallTimeToDate,
  parseGameDate,
} from "./format";
import { formatMoney } from "./money";
import { refreshSharedDataSafely } from "./refresh-shared-data";
import { saveGameEventLog, type GameEventWrite } from "./game-events-db";
import { splitGuests } from "./guests";

const GAMES_TABLE = "games";
const PLAYERS_TABLE = "game_players";

type GameRow = {
  id: string;
  played_at: string;
  date_label: string;
  duration_label: string;
  blinds_label: string;
  small_blind: number | string | null;
  big_blind: number | string | null;
  location: string;
  total_pot: number | string;
  chip_discrepancy_pence: number | null;
  /** Finishing places, for a tournament. Undefined until 20261225_tournaments.sql is applied. */
  tournament?: unknown;
  /** Undefined until 20270103_groups_settings.sql is applied. */
  banker?: string | null;
  food_payer?: string | null;
};

type PlayerRow = {
  game_id: string;
  player_name: string;
  buy_in: number | string;
  cash_out: number | string;
  food: number | string;
  /** Absent until supabase/migrations/20261215_game_players_is_guest.sql is applied. */
  is_guest?: boolean | null;
};

type GameRowWithPlayers = GameRow & { game_players: PlayerRow[] | null };

// Base columns exist from day one; chip_discrepancy_pence is the new one
// added by supabase/migrations/chip_discrepancy.sql. Kept separate so a read
// can fall back to the base list (see isMissingChipDiscrepancyColumn) and
// ship ahead of that migration being applied, same as save_game's own
// PGRST202/42883 fallback above.
const GAME_COLUMNS_BASE =
  "id, played_at, date_label, duration_label, blinds_label, small_blind, big_blind, location, total_pot";
const GAME_COLUMNS = `${GAME_COLUMNS_BASE}, chip_discrepancy_pence`;
const TOURNAMENT_COLUMN = "tournament";
const MONEY_COLUMNS = "banker, food_payer";
const PLAYER_COLUMNS_BASE = "game_id, player_name, buy_in, cash_out, food";
const PLAYER_COLUMNS = `${PLAYER_COLUMNS_BASE}, is_guest`;

/**
 * True when the error means the `chip_discrepancy_pence` column hasn't been
 * added yet (migration not applied): Postgres reports 42703 (undefined
 * column) naming it. Anything else is a real failure and must not fall back.
 */
function isMissingChipDiscrepancyColumn(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && !!error.message?.includes("chip_discrepancy_pence");
}

/**
 * True when the error means `game_players.is_guest` doesn't exist yet
 * (migration 20261215_game_players_is_guest.sql not applied). Reads then fall
 * back to "nobody is a guest"; writes that include a guest refuse to run.
 */
function isMissingGuestColumn(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && !!error.message?.includes("is_guest");
}

/** True when `games.tournament` doesn't exist yet (20261225_tournaments.sql not applied): nothing is a tournament then. */
function isMissingTournamentColumn(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && !!error.message?.includes(TOURNAMENT_COLUMN);
}

/** True when nights can't say who held the money yet (20270103_groups_settings.sql not applied): it's whoever does now. */
function isMissingMoneyColumns(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && /\b(banker|food_payer)\b/.test(error.message ?? "");
}

/**
 * Read games with their players, tolerating any optional column being
 * absent (chip_discrepancy_pence, is_guest, tournament, banker): on a "column missing" error it
 * drops that column and asks again. One game when `id` is given (data is the
 * row or null), otherwise every game newest first (data is an array).
 */
async function selectGamesWithPlayers(
  client: SupabaseClient,
  id?: string,
): Promise<{ data: unknown; error: { code?: string | null; message?: string | null } | null }> {
  let chip = true;
  let guest = true;
  let tournament = true;
  let money = true;
  for (let attempt = 0; attempt < 5; attempt++) {
    const cols = `${chip ? GAME_COLUMNS : GAME_COLUMNS_BASE}${tournament ? `, ${TOURNAMENT_COLUMN}` : ""}${money ? `, ${MONEY_COLUMNS}` : ""}, ${PLAYERS_TABLE}(${
      guest ? PLAYER_COLUMNS : PLAYER_COLUMNS_BASE
    })`;
    const q = client.from(GAMES_TABLE).select(cols);
    const res = id
      ? await q.eq("id", id).maybeSingle()
      : await q.order("played_at", { ascending: false });
    if (res.error) {
      if (chip && isMissingChipDiscrepancyColumn(res.error)) {
        chip = false;
        continue;
      }
      if (guest && isMissingGuestColumn(res.error)) {
        guest = false;
        continue;
      }
      if (tournament && isMissingTournamentColumn(res.error)) {
        tournament = false;
        continue;
      }
      if (money && isMissingMoneyColumns(res.error)) {
        money = false;
        continue;
      }
    }
    return { data: res.data, error: res.error };
  }
  return { data: null, error: { message: "could not read games" } };
}

/**
 * A guest can only be saved once the `is_guest` column exists; otherwise the
 * old save would store them as an ordinary player and they'd leak into every
 * leaderboard. Checked before writing, only for a game that has guests.
 */
async function assertGuestsSupported(client: SupabaseClient): Promise<void> {
  const { error } = await client.from(PLAYERS_TABLE).select("is_guest").limit(1);
  if (!error) return;
  if (isMissingGuestColumn(error)) {
    throw new Error(
      "Guest players need a database update that hasn't been applied yet. Remove the guest, or ask Toby to apply it.",
    );
  }
  throw error;
}

// Postgres NUMERIC columns come back as strings via PostgREST to preserve
// precision. Coerce defensively so callers can do arithmetic without
// thinking about it.
const num = (v: number | string | null | undefined): number => {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : 0;
};

export type SaveFinalizedGameInput = {
  id: string;
  playedAt: Date;
  durationMinutes: number;
  smallBlind: number;
  bigBlind: number;
  location: string;
  players: {
    name: string;
    buyIn: number;
    cashOut: number;
    food: number;
    /** One-night guest: stored with `is_guest`, kept out of lifetime stats. */
    guest?: boolean;
  }[];
  /** Set when a chip mismatch was auto-balanced evenly before finalizing
   * (positive = over the pot, negative = short); null when the buy-ins and
   * cash-outs already matched, so no auto-balance was needed. */
  chipDiscrepancyPence: number | null;
  /**
   * The full live event log for this game (rebuys, busts, undos, ...) —
   * see game-events-db.ts. Optional: omitted entirely, the event log is
   * simply not saved (keeps existing callers/tests working as-is). Saving
   * it is best-effort and never blocks or fails the game save itself.
   */
  events?: GameEventWrite[];
  /** Finishing places, for a tournament. Its blinds are chips, not pounds, so they aren't saved as money. */
  tournament?: SavedTournament;
};

const formatDurationLabel = (mins: number): string => {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${m.toString().padStart(2, "0")}m`;
};

const formatBlindsLabel = (sb: number, bb: number): string =>
  `${formatMoney(sb)} / ${formatMoney(bb)}`;

export type GamePlayerWrite = {
  name: string;
  buyIn: number;
  cashOut: number;
  food: number;
  /** One-night guest (see src/lib/guests.ts). */
  guest?: boolean;
};

/** Everything one save writes: the game row plus its complete player list. */
type GameWrite = {
  id: string;
  playedAt: Date;
  dateLabel: string;
  durationLabel: string;
  blindsLabel: string;
  smallBlind: number;
  bigBlind: number;
  location: string;
  players: GamePlayerWrite[];
  chipDiscrepancyPence: number | null;
  tournament?: SavedTournament;
};

const toCents = (n: number): number => Math.round(n * 100);

/**
 * Same rules as the `save_game` database function, checked here too so the
 * fallback path (and a clear message before any network call) behaves the
 * same: at least one player, a name for each, no duplicates, no negative or
 * non-numeric money, and buy-ins equal to cash-outs to the penny.
 */
export function validateGameWrite(players: GamePlayerWrite[]): void {
  if (players.length === 0) throw new Error("A game needs at least one player.");
  const seen = new Set<string>();
  let buyCents = 0;
  let cashCents = 0;
  for (const p of players) {
    const name = (p.name ?? "").trim();
    if (!name) throw new Error("Every player needs a name.");
    const key = name.toLowerCase();
    if (seen.has(key)) throw new Error(`${name} is in the game twice.`);
    seen.add(key);
    for (const v of [p.buyIn, p.cashOut, p.food]) {
      if (!Number.isFinite(v) || v < 0) {
        throw new Error(`${name} has an invalid amount.`);
      }
    }
    buyCents += toCents(p.buyIn);
    cashCents += toCents(p.cashOut);
  }
  if (buyCents !== cashCents) {
    throw new Error(
      `Buy-ins (${formatMoney(buyCents / 100)}) must equal cash-outs (${formatMoney(cashCents / 100)}).`,
    );
  }
}

/**
 * True when the error means the `save_game` database function has not been
 * created yet (migration not applied): PostgREST says PGRST202 when the
 * function is not in its schema cache, Postgres says 42883 for an undefined
 * function. Anything else is a real failure and must not fall back.
 */
export function isMissingSaveGameRpc(
  error: { code?: string | null } | null | undefined,
): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

/**
 * Write a game and replace its players. Preferred path: one `save_game`
 * database call, which is all-or-nothing (see
 * supabase/migrations/save_game_rpc.sql). Until that migration is applied the
 * call reports the function missing and we fall back to the older three-step
 * write (game row, delete players, insert players).
 */
async function persistGame(client: SupabaseClient, w: GameWrite): Promise<void> {
  validateGameWrite(w.players);
  if (w.players.some((p) => p.guest)) await assertGuestsSupported(client);

  const { error } = await client.rpc("save_game", {
    p_game: {
      id: w.id,
      played_at: w.playedAt.toISOString(),
      date_label: w.dateLabel,
      duration_label: w.durationLabel,
      blinds_label: w.blindsLabel,
      small_blind: w.smallBlind,
      big_blind: w.bigBlind,
      location: w.location,
      chip_discrepancy_pence: w.chipDiscrepancyPence,
      ...(w.tournament ? { tournament: w.tournament } : {}),
    },
    p_players: w.players.map((p) => ({
      player_name: p.name,
      buy_in: p.buyIn,
      cash_out: p.cashOut,
      food: p.food,
      ...(p.guest ? { is_guest: true } : {}),
    })),
  });
  if (!error) return;
  if (!isMissingSaveGameRpc(error)) throw error;

  await persistGameLegacy(client, w);
}

/** The original multi-step write. Not atomic; kept only as a fallback. */
async function persistGameLegacy(client: SupabaseClient, w: GameWrite): Promise<void> {
  const totalPot = w.players.reduce((sum, p) => sum + (p.buyIn || 0), 0);
  const { data: { user } } = await client.auth.getUser();

  const gamePayload = {
    id: w.id,
    played_at: w.playedAt.toISOString(),
    date_label: w.dateLabel,
    duration_label: w.durationLabel,
    blinds_label: w.blindsLabel,
    small_blind: w.smallBlind,
    big_blind: w.bigBlind,
    location: w.location,
    total_pot: totalPot,
    created_by: user?.id ?? null,
    chip_discrepancy_pence: w.chipDiscrepancyPence,
  };

  // Upsert the parent row so a re-finalize after a typo correction
  // overwrites cleanly instead of failing on the PK.
  const { error: gameErr } = await client
    .from(GAMES_TABLE)
    .upsert(gamePayload, { onConflict: "id" });
  if (gameErr) throw gameErr;

  // Replace player rows wholesale: whatever's on screen now is the truth.
  const { error: delErr } = await client
    .from(PLAYERS_TABLE)
    .delete()
    .eq("game_id", w.id);
  if (delErr) throw delErr;

  const playerPayload = w.players.map((p) => ({
    game_id: w.id,
    player_name: p.name,
    buy_in: p.buyIn,
    cash_out: p.cashOut,
    food: p.food,
    ...(p.guest ? { is_guest: true } : {}),
  }));
  const { error: insErr } = await client
    .from(PLAYERS_TABLE)
    .insert(playerPayload);
  if (insErr) throw insErr;
}

/**
 * Date a game by when it STARTED, not when End Game was tapped: a Saturday
 * game that ends at 2am still belongs to Saturday (and to that season). Takes
 * the live game's event list (any order) and falls back to `fallback` (now)
 * when there is no readable "start" event.
 */
export function playedAtFromEvents(
  events: { type: string; ts: Date | string }[],
  fallback: Date = new Date(),
): Date {
  const start = events.find((e) => e.type === "start");
  const d = start ? new Date(start.ts) : null;
  return d && Number.isFinite(d.getTime()) ? d : fallback;
}

/**
 * The `played_at` to store after an edit. The date comes from the edit form
 * (date picker, "2026-12-05", or any date the app can read, UK order). If it
 * is still the same London day as the stored time, the stored time is kept
 * untouched; otherwise the game is placed at 20:00 London time on the new
 * day. Unreadable input throws instead of silently keeping the old date.
 */
export function resolveEditedPlayedAt(
  dateInput: string,
  existingPlayedAt?: string | null,
): Date {
  const day = parseGameDate(dateInput);
  if (!day) {
    throw new Error(`Use a date like 5 Dec 2026 (couldn't read "${dateInput}").`);
  }
  if (existingPlayedAt) {
    const existing = new Date(existingPlayedAt);
    if (
      Number.isFinite(existing.getTime()) &&
      gameDateKey(existing) === gameDateKey(`${day.year}-${day.month}-${day.day}`)
    ) {
      return existing;
    }
  }
  return londonWallTimeToDate(day, 20, 0);
}

/**
 * Is this game already in history? `null` means it couldn't be checked, which
 * callers must not read as "no".
 */
export async function isGameSaved(
  client: SupabaseClient,
  id: string,
  timeoutMs = 6000,
): Promise<boolean | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const { data, error } = await client
      .from("games")
      .select("id")
      .eq("id", id)
      .abortSignal(abort.signal)
      .maybeSingle();
    return error ? null : !!data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Persist a finalized live game. Writes the parent row + all player rows in
 * one all-or-nothing step (falling back to separate writes until the
 * `save_game` migration is applied).
 * Caller (the live-game finalize handler) should run this BEFORE clearing
 * the sessionStorage snapshot so a failed write leaves the session
 * recoverable on refresh.
 *
 * Returns the saved record's id on success, throws on failure so the caller
 * can show a toast and keep the snapshot alive.
 */
export async function saveFinalizedGame(
  client: SupabaseClient,
  input: SaveFinalizedGameInput,
): Promise<string> {
  await persistGame(client, {
    id: input.id,
    playedAt: input.playedAt,
    // London calendar day, so the label matches how the date is read
    // everywhere else (not the phone's own time zone).
    dateLabel: formatGameDate(input.playedAt),
    durationLabel: formatDurationLabel(input.durationMinutes),
    blindsLabel: input.tournament ? "Tournament" : formatBlindsLabel(input.smallBlind, input.bigBlind),
    smallBlind: input.tournament ? 0 : input.smallBlind,
    bigBlind: input.tournament ? 0 : input.bigBlind,
    tournament: input.tournament,
    location: input.location,
    players: input.players,
    chipDiscrepancyPence: input.chipDiscrepancyPence,
  });

  // Best-effort, after the real (money-critical) save above has already
  // succeeded. Never throws — see saveGameEventLog's own doc comment — so a
  // failure here (most likely: the game_events migration isn't applied in
  // this environment yet) can never turn a successful End Game into a
  // failed one. Skipped entirely when the caller didn't pass events.
  if (input.events && input.events.length > 0) {
    await saveGameEventLog(client, input.id, input.events);
  }

  await refreshSharedDataSafely();
  return input.id;
}

const rowToHistoricalPlayer = (r: PlayerRow): HistoricalPlayer => ({
  name: r.player_name,
  buyIn: num(r.buy_in),
  cashOut: num(r.cash_out),
  food: num(r.food),
  ...(r.is_guest ? { guest: true } : {}),
});

const rowsToHistoricalGame = (
  game: GameRow,
  players: PlayerRow[],
): HistoricalGame => {
  // Guests are split off `players` here, at the one place every saved game is
  // read, so no lifetime screen can pick them up by accident.
  const { players: registered, guests } = splitGuests(players.map(rowToHistoricalPlayer));
  const tournament = parseSavedTournament(game.tournament);
  return {
  id: game.id,
  playedAt: game.played_at,
  date: formatGameDate(game.date_label),
  duration: formatDuration(game.duration_label),
  blinds: game.blinds_label,
  totalPot: num(game.total_pot),
  location: game.location,
  players: registered,
  ...(guests.length > 0 ? { guests } : {}),
  // Plain integer column (not NUMERIC), so no string-coercion needed — it
  // comes back from Postgres as a number or null already.
  chipDiscrepancyPence: game.chip_discrepancy_pence,
  ...(tournament ? { tournament } : {}),
  ...(game.banker ? { banker: game.banker } : {}),
  ...(game.food_payer ? { foodPayer: game.food_payer } : {}),
  };
};

/**
 * Fetch every saved game in the same shape the hardcoded historical array
 * uses, so the games index can `[...seed, ...saved]` without translating.
 * Sorted most-recent first to match the seed order.
 *
 * Failures (missing table, network) resolve to an empty array — the seed
 * array still renders so the page is never blank.
 */
export async function fetchSavedGames(
  client: SupabaseClient,
): Promise<HistoricalGame[]> {
  try {
    return await fetchSavedGamesOrThrow(client);
  } catch {
    return [];
  }
}

/**
 * Same as `fetchSavedGames`, but a database or network error throws instead
 * of resolving to `[]`. The server-side cache (shared-data.ts) uses this so
 * a failed read is never cached as "no games".
 */
export async function fetchSavedGamesOrThrow(
  client: SupabaseClient,
): Promise<HistoricalGame[]> {
  // One request: PostgREST embeds each game's player rows via the
  // game_players.game_id foreign key, instead of a second round trip keyed on
  // the ids from the first.
  const { data: raw, error } = await selectGamesWithPlayers(client);
  const data = raw as unknown[] | null;
  if (error) throw error;
  if (!data || data.length === 0) return [];

  return (data as GameRowWithPlayers[]).map((g) =>
    rowsToHistoricalGame({ ...g, chip_discrepancy_pence: g.chip_discrepancy_pence ?? null }, g.game_players ?? []),
  );
}

/**
 * One saved game, or null if there is no such row. THROWS when it can't be
 * read, so callers that say "not found" never do so because of a network blip. Use for money and the
 * game's own page.
 */
export async function fetchSavedGameOrThrow(
  client: SupabaseClient,
  id: string,
): Promise<HistoricalGame | null> {
  const { data: game, error } = await selectGamesWithPlayers(client, id);
  if (error) throw new Error(`game read: ${error.message ?? "failed"}`);
  if (!game) return null;
  const row = game as GameRowWithPlayers;
  return rowsToHistoricalGame(
    { ...row, chip_discrepancy_pence: row.chip_discrepancy_pence ?? null },
    row.game_players ?? [],
  );
}

/** As above, but a failed read is also null. */
export async function fetchSavedGame(
  client: SupabaseClient,
  id: string,
): Promise<HistoricalGame | null> {
  try {
    return await fetchSavedGameOrThrow(client, id);
  } catch {
    return null;
  }
}

function parseBlinds(blindsStr: string): { sb: number; bb: number } {
  const clean = blindsStr.replace(/[£€$₹R]/g, "");
  const parts = clean.split("/").map(p => parseFloat(p.trim()));
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return { sb: parts[0], bb: parts[1] };
  }
  const matches = clean.match(/\d+(\.\d+)?/g);
  if (matches && matches.length >= 2) {
    return { sb: parseFloat(matches[0]), bb: parseFloat(matches[1]) };
  }
  return { sb: 0, bb: 0 };
}

/**
 * Edit a game's metadata and its player list. Overwrites/upserts the game row in
 * Supabase and replaces player rows. Enforces zero-sum rules at the db layer if needed.
 */
export async function updateGameAndPlayers(
  client: SupabaseClient,
  gameId: string,
  input: {
    date: string;
    duration: string;
    blinds: string;
    location: string;
    players: {
      name: string;
      buyIn: number;
      cashOut: number;
      food: number;
      guest?: boolean;
    }[];
  }
): Promise<void> {
  const { sb, bb } = parseBlinds(input.blinds);

  // Get the existing game so an unchanged date keeps its stored time, and so
  // editing metadata here (not a live table — there's no in-progress
  // auto-balance to report) doesn't wipe out a chip-discrepancy note an
  // earlier live finalize already recorded for this game.
  const { data: existingGame, error } = await client
    .from(GAMES_TABLE)
    .select("played_at, chip_discrepancy_pence")
    .eq("id", gameId)
    .maybeSingle();
  // Saving anyway would lose the start time and the note.
  if (error) throw new Error(`Couldn't read the night first: ${error.message}`);

  const playedAt = resolveEditedPlayedAt(input.date, existingGame?.played_at);

  await persistGame(client, {
    id: gameId,
    playedAt,
    dateLabel: formatGameDate(playedAt),
    durationLabel: formatDuration(input.duration),
    blindsLabel: input.blinds.trim(),
    chipDiscrepancyPence: existingGame?.chip_discrepancy_pence ?? null,
    smallBlind: sb,
    bigBlind: bb,
    location: input.location.trim(),
    players: input.players,
  });

  await refreshSharedDataSafely();
}

/** A night from before the app. Its caller refreshes the pages, because this runs on the server. */
export async function saveOldNight(
  client: SupabaseClient,
  night: { id: string; date: string; duration: string; blinds: string; location: string; players: GamePlayerWrite[] },
): Promise<void> {
  const { sb, bb } = parseBlinds(night.blinds);
  const playedAt = resolveEditedPlayedAt(night.date);
  await persistGame(client, {
    id: night.id,
    playedAt,
    dateLabel: formatGameDate(playedAt),
    durationLabel: formatDuration(night.duration),
    blindsLabel: night.blinds,
    chipDiscrepancyPence: null,
    smallBlind: sb,
    bigBlind: bb,
    location: night.location,
    players: night.players,
  });
}

/** Whether there's somewhere to save a tournament yet (20261225_tournaments.sql). */
export async function tournamentsReady(sb: SupabaseClient): Promise<boolean> {
  const { error } = await sb.from("games").select(TOURNAMENT_COLUMN).limit(1);
  return !error;
}
