// What a connected TV shows: the live game, the game that's just finished, or
// the next night, as ready-made words and numbers (tv-types.ts). Server only.

import { settingsHere } from "./groups/settings";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describeNext, isOnBreak, levelAt, nextPlayingIndex, parseScheduleState } from "./blind-schedule";
import { formatStartTime, gameDateKey, todayUkIso } from "./format";
import { computePosterResult } from "./game-poster-data";
import { fetchSavedGameOrThrow } from "./games-db";
import type { HistoricalGame } from "./historical-games";
import type { LiveGameSnapshot } from "./live-game-store";
import { chipCount, parsePoints, stacksOf } from "./points-night";
import { formatMoney } from "./money";
import { pickNextGame, workOutNextGame, type NextGame } from "./next-game";
import { readNights } from "./next-game-data";
import { getSharedData } from "./shared-data";
import { getNextGameData } from "./shared-next-game";
import { cardsOf, clothOf, parseTableLook, startingLook, type TableLook } from "./table-looks";
import type { TvGame, TvLook, TvNext, TvPerson, TvPlayer, TvShow, TvWinner } from "./tv-types";
import { placings, type PointsNight } from "./points-night";
import { cupMoney, parseTournament, prizePool } from "./tournament";
import { pointsNightSavedSince, savedPointsNightIds } from "./points-nights-db";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A live row left this long is abandoned, as in live-games-active.ts. */
const LIVE_FOR = 18 * HOUR;
/** How long the winner stays up after the game is saved. */
export const WINNER_FOR = 2 * HOUR;
/** A game that started longer ago than this was typed in later, not played tonight. */
const PLAYED_WITHIN = 36 * HOUR;

/** name -> photo address, from the players list. */
export type Avatars = Record<string, string>;

/** The columns read from a live row. Whatever a phone saved, so nothing is trusted. */
export type LiveRow = {
  id: string;
  meta?: unknown;
  players?: unknown;
  timer?: unknown;
  blinds?: unknown;
  schedule?: unknown;
  look?: unknown;
  points?: unknown;
  tournament?: unknown;
};

type Raw<T> = { [K in keyof T]?: unknown };

const obj = <T>(value: unknown): Raw<T> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw<T>) : null;
const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const pence = (pounds: number) => Math.round(pounds * 100);

const shortMoney = (pounds: number) => formatMoney(pounds, { short: true });
/** Blinds the way the group says them: "30p", "£1", "£2.50". */
export const blindText = (pounds: number) => (settingsHere().currency === "GBP" && pence(pounds) < 100 ? `${pence(pounds)}p` : shortMoney(pounds));

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** "20 minutes", "1 hour 30 minutes". */
export function lastsText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? count(h, "hour") : "", m || !h ? count(m, "minute") : ""].filter(Boolean).join(" ");
}

/**
 * A photo sized for the TV, or null for a plain card with their initial. Only
 * what next.config.ts lets the image resizer fetch, or it would draw nothing.
 */
export function photoSrc(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 2000 || /[\s\\]/.test(value)) return null;
  if (value.startsWith("/")) {
    // A path on this site. No query: Next 16 won't resize those.
    if (value.startsWith("//") || value.startsWith("/_next/") || /[?#]|\.\./.test(value)) return null;
  } else {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)) return null;
    if (url.username || url.password) return null;
  }
  return `/_next/image?url=${encodeURIComponent(value)}&w=640&q=75`;
}

function listPhoto(name: string, avatars: Avatars): string | null {
  const key = Object.hasOwn(avatars, name) ? name : Object.keys(avatars).find((n) => n.toLowerCase() === name.toLowerCase());
  return key ? photoSrc(avatars[key]) : null;
}

const lookOf = (look: TableLook): TvLook => ({ cloth: clothOf(look), cards: cardsOf(look) });

/** The live row as the TV draws it, or null if it can't be read. */
export function gameFromRow(row: LiveRow, avatars: Avatars, now: Date): TvGame | null {
  const timer = obj<LiveGameSnapshot["timer"]>(row.timer);
  const blinds = obj<LiveGameSnapshot["blinds"]>(row.blinds);
  if (!timer || !blinds || !Array.isArray(row.players)) return null;

  let small = amount(blinds.smallBlind);
  let big = amount(blinds.bigBlind);
  // Seconds.
  const length = amount(timer.maxTime);
  if (!small || !big || !length) return null;

  const look = parseTableLook(row.look) ?? startingLook(now, null);
  // A points night: everything's in chips, and nobody's put any money in.
  const points = parsePoints(row.points);
  // A tournament is played in chips too, but what's in the pot is real money: the prizes.
  const cup = parseTournament(row.tournament);
  const words = points ? chipCount : shortMoney;

  let pot = 0;
  const players: TvPlayer[] = [];
  for (const raw of row.players) {
    const p = obj<LiveGameSnapshot["players"][number]>(raw);
    if (!p || typeof p.name !== "string" || !p.name.trim()) continue;
    const name = p.name;
    const buyIn = points ? stacksOf(points, name) * points.chips : (amount(Number(p.buyIn)) ?? 0);
    const cashOut = amount(p.cashOut);
    pot += pence(buyIn);
    players.push({
      name,
      photo: photoSrc(p.avatar_url) ?? listPhoto(name, avatars),
      money: words(buyIn),
      is: cashOut === null ? "in" : cashOut === 0 ? "out" : "left",
      ...(cashOut ? { took: shortMoney(cashOut) } : {}),
      ...(look.star === name ? { star: true as const } : {}),
    });
  }
  if (players.length === 0) return null;

  // A running clock is saved by when it ends, a paused one by what's left.
  const running = timer.isRunning === true && typeof timer.endsAt === "number" && Number.isFinite(timer.endsAt);
  const of = length * 1000;
  const left = running
    ? (timer.endsAt as number) - now.getTime()
    : (amount(timer.remainingMs) ?? (amount(timer.timeLeft) ?? NaN) * 1000);
  if (!Number.isFinite(left)) return null;

  const schedule = parseScheduleState(row.schedule) ?? undefined;
  const onBreak = isOnBreak(schedule);
  if (schedule && onBreak) {
    // The row holds the blinds from before the break.
    const after = levelAt(schedule.levels, nextPlayingIndex(schedule.levels, schedule.index));
    small = after.sb;
    big = after.bb;
  }

  const blind = points || cup ? chipCount : blindText;
  const pair = (sb: number, bb: number) => `${blind(sb)} / ${blind(bb)}`;
  let next: string | null = pair(small * 2, big * 2);
  if (schedule) {
    const coming = describeNext(schedule);
    next =
      coming.kind === "repeat"
        ? null
        : coming.kind === "break"
          ? `a ${coming.minutes} minute break`
          : pair(coming.level.sb, coming.level.bb);
  }

  const level = amount(blinds.blindLevel);
  return {
    show: "game",
    id: row.id,
    look: lookOf(look),
    // Never more than the whole level, however far out the host's phone clock is.
    clock: { left: Math.round(Math.min(of, Math.max(0, left))), of, running, break: onBreak },
    counting: obj<NonNullable<LiveGameSnapshot["meta"]>>(row.meta)?.counting === true,
    level: level ? Math.floor(level) : 1,
    bigBlind: pence(big),
    blinds: [blind(small), blind(big)],
    next,
    lasts: lastsText(Math.max(1, Math.round(length / 60))),
    pot: cup ? cupMoney(prizePool(cup, players.map((p) => p.name))) : words(pot / 100),
    players,
  };
}

const WAYS = ["THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN"];

function winnersTitle(names: string[]): string {
  const [first, second] = names.map((name) => name.toLocaleUpperCase("en-GB"));
  if (names.length === 1) return `${first} TAKES IT`;
  return names.length === 2 ? `${first} & ${second} SPLIT IT` : `A ${WAYS[names.length - 3] ?? names.length}-WAY SPLIT`;
}

/** The result of a points night. */
export function winnerFromPoints(night: PointsNight, avatars: Avatars): TvWinner {
  const placed = placings(night.players, night.startingChips);
  const person = ({ name }: { name: string }): TvPerson => ({ name, photo: listPhoto(name, avatars) });
  const top = placed.filter((p) => p.place === 1);
  const points = top[0].points;
  return {
    show: "winner",
    id: night.id,
    look: { cloth: "purple", cards: "neon" },
    winners: top.map(person),
    title: winnersTitle(top.map((p) => p.name)),
    // A guest has no points, so it's their chips.
    money: points === null ? `${chipCount(top[0].chips)} chips` : `${points} points${top.length > 1 ? " each" : ""}`,
    others: placed.filter((p) => p.place > 1).map(person),
  };
}

/** The result of a saved game, or null if nobody made a profit. */
export function winnerFromGame(game: HistoricalGame, avatars: Avatars, now: Date): TvWinner | null {
  const everyone = [...game.players, ...(game.guests ?? [])];
  // The same sums as the results picture: cash-out less buy-in, biggest first.
  const { winners } = computePosterResult({ ...game, players: everyone }, new Set());
  if (winners.length === 0) return null;
  const top = winners.filter((w) => pence(w.net) === pence(winners[0].net));
  const names = new Set(top.map((w) => w.name));
  const person = (name: string): TvPerson => ({ name, photo: listPhoto(name, avatars) });
  const won = formatMoney(top[0].net, { signed: true, short: true });

  return {
    show: "winner",
    id: game.id,
    look: lookOf(startingLook(now, null)),
    winners: top.map((w) => person(w.name)),
    title: winnersTitle(top.map((w) => w.name)),
    money: top.length === 1 ? won : `${won} each`,
    others: everyone.filter((p) => !names.has(p.name)).map((p) => person(p.name)),
  };
}

const dayBefore = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - DAY).toISOString().slice(0, 10);

/** Noon UTC is the same calendar day in any UK season. */
const sayDate = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

function dayWord(iso: string, today: string): string {
  if (iso === today) return "TONIGHT";
  if (dayBefore(iso) === today) return "TOMORROW";
  return sayDate(iso, { weekday: "long" }).toUpperCase();
}

/** The next night as the TV words it. `lateNight` = last night's locked-in game may still be coming. */
export function nextFromNight(next: NextGame, today: string, now: Date, lateNight = false): TvNext {
  const card = (
    label: string,
    word: string,
    line: string,
    voters: { name: string; avatarUrl: string | null }[] = [],
  ): TvNext => ({
    show: "next",
    look: lookOf(startingLook(now, null)),
    label,
    word,
    line,
    people: voters.map((v) => ({ name: v.name, photo: photoSrc(v.avatarUrl) })),
    tonight: lateNight || (next?.kind === "confirmed" && next.dateIso === today),
  });
  const longDate = (iso: string) => sayDate(iso, { day: "numeric", month: "long" });

  if (!next) return card("NEXT GAME", "SOON", "No nights picked yet.");

  if (next.kind === "confirmed") {
    const date = next.dateIso === today ? "" : longDate(next.dateIso);
    const when = [date, formatStartTime(next.startTime)].filter(Boolean).join(", ");
    const who = next.yes > 0 ? `${next.yes} in.` : "Nobody in yet.";
    return card("NEXT GAME", dayWord(next.dateIso, today), when ? `${when}. ${who}` : who, next.voters);
  }

  const leader = next.leader;
  if (leader && leader.nights.length === 1 && leader.yes > 0) {
    const iso = leader.nights[0].game_date;
    return card("LOOKING LIKELY", dayWord(iso, today), `${longDate(iso)}. ${leader.yes} in so far.`, leader.voters);
  }
  return card("NEXT GAME", "YOU IN?", "Vote for a night in the app.", leader?.voters);
}

const ukHour = (now: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(now));

/** A photo is only decoration, so a players list that can't be read just means initials. */
async function avatarList(groupId: string): Promise<Avatars> {
  try {
    return (await getSharedData(groupId)).avatarMap;
  } catch {
    return {};
  }
}

/** The newest live game that's running: not a test, not already saved. */
async function liveGame(sb: SupabaseClient, groupId: string, now: Date): Promise<TvGame | null> {
  const { data, error } = await sb
    .from("live_games")
    .select(
      "id, meta:state->meta, players:state->players, timer:state->timer, blinds:state->blinds, schedule:state->schedule, look:state->look, points:state->points, tournament:state->tournament",
    )
    .gte("updated_at", new Date(now.getTime() - LIVE_FOR).toISOString())
    .order("updated_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`live games read: ${error.message}`);
  const rows = ((data ?? []) as unknown as LiveRow[]).filter((r) => obj<{ test: boolean }>(r.meta)?.test !== true);
  if (rows.length === 0) return null;

  // End Game saves to `games` first, so a row that's in both is over.
  const saved = await sb.from("games").select("id").in("id", rows.map((r) => r.id));
  if (saved.error) throw new Error(`games read: ${saved.error.message}`);
  const over = new Set([
    ...((saved.data ?? []) as { id: string }[]).map((g) => g.id),
    ...(await savedPointsNightIds(sb, rows.map((r) => r.id))),
  ]);

  for (const row of rows) {
    if (over.has(row.id)) continue;
    const game = gameFromRow(row, {}, now);
    if (!game) continue;
    // Only fetch the players list if the row is missing someone's photo.
    return game.players.every((p) => p.photo) ? game : gameFromRow(row, await avatarList(groupId), now);
  }
  return null;
}

/**
 * The game saved in the last couple of hours, if any. Read straight from the
 * database so it shows within seconds. `created_at` is set by the database on
 * the first save and editing a game leaves it alone; `played_at` rules out an
 * old night that's only now been typed in.
 */
async function justSaved(sb: SupabaseClient, now: Date): Promise<{ id: string; played_at: string } | null> {
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const { data, error } = await sb
    .from("games")
    .select("id, played_at, created_at")
    .gte("created_at", ago(WINNER_FOR))
    .gte("played_at", ago(PLAYED_WITHIN))
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`games read: ${error.message}`);
  const games = (data ?? []) as { id: string; played_at: string }[];
  if (games.length === 0) return null;

  const deleted = await sb.from("deleted_games").select("game_id").in("game_id", games.map((g) => g.id));
  if (deleted.error) throw new Error(`deleted games read: ${deleted.error.message}`);
  const gone = new Set(((deleted.data ?? []) as { game_id: string }[]).map((d) => d.game_id));
  return games.find((g) => !gone.has(g.id)) ?? null;
}

/** After midnight, is last night's locked-in game still to be played? */
async function lastNightOn(sb: SupabaseClient, today: string, playedThrough: string): Promise<boolean> {
  const yesterday = dayBefore(today);
  if (playedThrough >= yesterday) return false;
  // The cached calendar starts at today, so last night is read on its own.
  const nights = await readNights(sb, yesterday);
  const { confirmed } = pickNextGame(
    nights.options,
    new Set(nights.lockedDates),
    new Set(nights.confirmedOptionIds),
    yesterday,
  );
  return confirmed?.game_date === yesterday;
}

/** What a group's connected TVs should be showing. Throws if the database can't be read. */
export async function whatToShow(sb: SupabaseClient, groupId: string, now: Date): Promise<TvShow> {
  const game = await liveGame(sb, groupId, now);
  if (game) return game;

  const saved = await justSaved(sb, now);
  if (saved) {
    const full = await fetchSavedGameOrThrow(sb, saved.id);
    const winner = full && winnerFromGame(full, await avatarList(groupId), now);
    if (winner) return winner;
  }

  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const forPoints = await pointsNightSavedSince(sb, ago(WINNER_FOR), ago(PLAYED_WITHIN));
  if (forPoints) return winnerFromPoints(forPoints, await avatarList(groupId));

  const [data, shared] = await Promise.all([getNextGameData(groupId), getSharedData(groupId)]);
  if (!data) throw new Error("next game read failed");
  const today = todayUkIso(now);
  // Tonight's gone once it's been played, even before the cache has caught up.
  const playedThrough = [gameDateKey(shared.games[0]?.date), gameDateKey(saved?.played_at), data.lastPointsNight].sort()[2];
  const next = workOutNextGame(data, { userId: null, todayIso: today, playedThrough });
  const lateNight = ukHour(now) < 6 && (await lastNightOn(sb, today, playedThrough));
  return nextFromNight(next, today, now, lateNight);
}
