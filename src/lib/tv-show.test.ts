import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import type { HistoricalGame } from "./historical-games";
import type { NextGame } from "./next-game";
import type { NextGameData } from "./next-game-data";
import {
  blindText,
  gameFromRow,
  lastsText,
  nextFromNight,
  photoSrc,
  whatToShow,
  winnerFromGame,
  type LiveRow,
} from "./tv-show";

const cache = vi.hoisted(() => ({
  next: null as unknown,
  shared: { games: [] as { date: string }[], avatarMap: {} as Record<string, string> },
}));
vi.mock("./shared-data", () => ({ getSharedData: async () => cache.shared }));
vi.mock("./shared-next-game", () => ({ getNextGameData: async () => cache.next }));

// An ordinary evening, outside the Christmas and Halloween looks.
const NOW = new Date("2027-03-12T21:00:00Z");
const photo = "https://abc.supabase.co/storage/v1/object/public/avatars/ann.jpg";
const small = (url: string) => `/_next/image?url=${encodeURIComponent(url)}&w=640&q=75`;

const liveRow = (over: Partial<LiveRow> = {}): LiveRow => ({
  id: "g1",
  meta: {},
  players: [
    { name: "Ann", buyIn: 50, cashOut: null, avatar_url: photo },
    { name: "Bob", buyIn: 25.1, cashOut: 0 },
    { name: "Cat", buyIn: 25.2, cashOut: 80 },
  ],
  timer: { maxTime: 1200, timeLeft: 900, isRunning: true, endsAt: NOW.getTime() + 754_000 },
  blinds: { smallBlind: 0.3, bigBlind: 0.6, blindLevel: 3 },
  ...over,
});

const levels = [
  { sb: 0.1, bb: 0.2, minutes: 20 },
  { sb: 0.1, bb: 0.2, minutes: 15, isBreak: true },
  { sb: 0.5, bb: 1, minutes: 20 },
];

describe("small words", () => {
  it("says blinds the group's way", () => {
    expect([0.05, 0.3, 0.6, 1, 2.5].map(blindText)).toEqual(["5p", "30p", "60p", "£1", "£2.50"]);
  });
  it("says how long a level lasts", () => {
    expect([1, 20, 60, 90, 120].map(lastsText)).toEqual(["1 minute", "20 minutes", "1 hour", "1 hour 30 minutes", "2 hours"]);
  });
});

describe("photos", () => {
  it("resizes our own and uploaded ones", () => {
    expect(photoSrc(photo)).toBe(small(photo));
    expect(photoSrc("/pictures/a.webp")).toBe(small("/pictures/a.webp"));
  });
  it("turns down anything else", () => {
    for (const bad of [
      undefined,
      5,
      "",
      "https://ui-avatars.com/api/?name=Ann",
      "http://abc.supabase.co/a.jpg",
      "https://evil.example/a.jpg",
      "https://abc.supabase.co.evil.example/a.jpg",
      "https://user@abc.supabase.co/a.jpg",
      "//evil.example/a.jpg",
      "/\\evil.example",
      "/a/../b.jpg",
      "/a.jpg?x=1",
      "/_next/image?url=a",
      "data:image/png;base64,aa",
      "javascript:alert(1)",
    ])
      expect(photoSrc(bad), String(bad)).toBeNull();
  });
  it("keeps in step with next.config.ts", () => {
    expect(nextConfig.images?.remotePatterns?.map((p) => (p as { hostname: string }).hostname)).toEqual([
      "*.supabase.co",
    ]);
  });
});

describe("a live game", () => {
  it("is turned into words", () => {
    expect(gameFromRow(liveRow(), { bob: photo }, NOW)).toEqual({
      show: "game",
      id: "g1",
      look: { cloth: "green", cards: "neon" },
      clock: { left: 754_000, of: 1_200_000, running: true, break: false },
      counting: false,
      level: 3,
      bigBlind: 60,
      blinds: ["30p", "60p"],
      next: "60p / £1.20",
      lasts: "20 minutes",
      pot: "£100.30",
      potIs: "in the pot",
      players: [
        { name: "Ann", photo: small(photo), money: "£50", is: "in" },
        { name: "Bob", photo: small(photo), money: "£25.10", is: "out" },
        { name: "Cat", photo: null, money: "£25.20", is: "left", took: "£80" },
      ],
    });
  });
  it("says when the host's counting everyone up", () => {
    const counting = (meta: unknown) => gameFromRow({ ...liveRow(), meta }, {}, NOW)?.counting;
    expect(counting({ venue: "Ours", counting: true })).toBe(true);
    for (const meta of [undefined, null, {}, { counting: "true" }, "counting"]) expect(counting(meta)).toBe(false);
  });

  it("holds a paused clock, and stops at 0", () => {
    const clock = (timer: object) => gameFromRow(liveRow({ timer }), {}, NOW)?.clock;
    expect(clock({ maxTime: 600, timeLeft: 9, remainingMs: 61_500, isRunning: false, endsAt: null })).toEqual({
      left: 61_500,
      of: 600_000,
      running: false,
      break: false,
    });
    expect(clock({ maxTime: 600, timeLeft: 9, isRunning: false })?.left).toBe(9000);
    expect(clock({ maxTime: 600, timeLeft: 9, isRunning: true, endsAt: NOW.getTime() - 5000 })?.left).toBe(0);
    // A host phone running fast can't make the level longer than it is.
    expect(clock({ maxTime: 600, isRunning: true, endsAt: NOW.getTime() + 900_000 })?.left).toBe(600_000);
  });

  it("follows the schedule, through a break", () => {
    const at = (index: number) => gameFromRow(liveRow({ schedule: { levels, index }, blinds: { smallBlind: 0.1, bigBlind: 0.2, blindLevel: 1 } }), {}, NOW)!;
    expect(at(0)).toMatchObject({ blinds: ["10p", "20p"], next: "a 15 minute break", clock: { break: false } });
    expect(at(1)).toMatchObject({ blinds: ["50p", "£1"], next: "50p / £1", clock: { break: true }, level: 1 });
    expect(at(2).next).toBeNull();
    expect(at(3).next).toBeNull();
  });

  it("marks the birthday player and wears the row's look", () => {
    const game = gameFromRow(liveRow({ look: { felt: "blue", back: "gold", night: "birthday", star: "Bob" } }), {}, NOW)!;
    expect(game.look).toEqual({ cloth: "birthday", cards: "birthday" });
    expect(game.players.map((p) => p.star)).toEqual([undefined, true, undefined]);
  });

  it("is no game when the row can't be read", () => {
    for (const over of [
      { players: undefined },
      { players: [] },
      { players: [null, 3, { buyIn: 5 }] },
      { timer: null },
      { timer: { maxTime: "20" } },
      { timer: { maxTime: 1200 } },
      { blinds: undefined },
      { blinds: { smallBlind: "1", bigBlind: 2 } },
    ])
      expect(gameFromRow(liveRow(over), {}, NOW), JSON.stringify(over)).toBeNull();
  });
});

const savedGame = (nets: [string, number][], guests: [string, number][] = []): HistoricalGame => {
  const player = ([name, net]: [string, number]) => ({ name, buyIn: 200, cashOut: 200 + net, food: 7 });
  return {
    id: "g1",
    date: "12 Mar 2027",
    duration: "",
    blinds: "",
    totalPot: 0,
    location: "",
    players: nets.map(player),
    guests: guests.map(player),
  };
};

describe("the winner", () => {
  const result = (nets: [string, number][], guests?: [string, number][]) => winnerFromGame(savedGame(nets, guests), { Ann: photo }, NOW);

  it("is the biggest profit, food aside", () => {
    expect(result([["Bob", -140], ["Ann", 140], ["Cat", 0]])).toMatchObject({
      id: "g1",
      title: "Ann won the night",
      money: "+£140",
      winners: [{ name: "Ann", photo: small(photo) }],
      others: [{ name: "Bob" }, { name: "Cat" }],
    });
  });
  it("can be a guest", () => {
    expect(result([["Ann", -10]], [["Gus", 10]])).toMatchObject({ title: "Gus won the night", others: [{ name: "Ann" }] });
  });
  it("is shared on a tie", () => {
    expect(result([["Ann", 40], ["Bob", 40], ["Cat", -80]])).toMatchObject({ title: "Ann and Bob shared it", money: "+£40 each" });
    expect(result([["A", 20], ["B", 20], ["C", 20], ["D", -60]])).toMatchObject({ title: "A, B and C shared it", money: "+£20 each" });
    expect(result([["A", 2.5], ["B", 2.5], ["C", 2.5], ["D", 2.5], ["E", -10]])?.title).toBe("A, B, C and D shared it");
  });
  it("isn't anyone when nobody made a profit", () => {
    expect(result([["Ann", 0], ["Bob", 0]])).toBeNull();
  });
});

const voters = [{ userId: "u1", name: "Ann", avatarUrl: photo }];
const night = (date: string, startTime = "19:30:00") => ({ id: date, poll_id: "p", game_date: date, start_time: startTime }) as never;
const confirmed = (dateIso: string, yes = 6, startTime = "19:30:00"): NextGame => ({
  kind: "confirmed",
  option: night(dateIso),
  dateIso,
  countdown: "",
  startTime,
  yes,
  signedIn: false,
  myVote: null,
  addedBy: null,
  voters,
});
const open = (dates: string[], yes: number): NextGame => ({
  kind: "open",
  signedIn: false,
  voted: false,
  leader: yes ? { nights: dates.map((d) => night(d)), yes, voters, myVote: null, addedBy: null } : null,
});

describe("the next night", () => {
  const card = (next: NextGame, today = "2027-01-04") => nextFromNight(next, today, NOW);

  it("words a locked-in night", () => {
    expect(card(confirmed("2027-01-08"))).toMatchObject({
      label: "Next game",
      word: "Friday",
      line: "8 January, 7:30pm",
      starts: "19:30",
      people: [{ name: "Ann", photo: small(photo) }],
      tonight: false,
    });
    expect(card(confirmed("2027-01-08", 8), "2027-01-08")).toMatchObject({ word: "Tonight", line: "7:30pm", tonight: true });
    expect(card(confirmed("2027-01-08", 0, ""), "2027-01-07")).toMatchObject({ word: "Tomorrow", line: "8 January. Nobody in yet." });
    expect(card(confirmed("2027-01-08", 0, ""), "2027-01-08").line).toBe("Nobody in yet.");
  });
  it("words a vote", () => {
    expect(card(open(["2027-01-08"], 3))).toMatchObject({ label: "Looking likely", word: "Friday", line: "8 January" });
    for (const next of [open(["2027-01-08", "2027-01-09"], 3), open([], 0)])
      expect(card(next)).toMatchObject({ label: "Next game", word: "You in?", line: "Vote for a night in the app.", tonight: false });
    expect(card(null)).toMatchObject({ word: "Soon", line: "No nights picked yet.", people: [] });
  });
});

// ---------------------------------------------------------------------------
// The whole thing, against a pretend database.

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

function fakeDb(tables: Tables, failing = ""): SupabaseClient {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const answer = (data: unknown) =>
        table === failing ? { data: null, error: { message: "down" } } : { data, error: null };
      const q = {
        select: () => q,
        gte: (col: string, v: string) => ((rows = rows.filter((r) => String(r[col]) >= v)), q),
        eq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col] === v)), q),
        in: (col: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[col]))), q),
        order: (col: string, o?: { ascending?: boolean }) => {
          rows.sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (o?.ascending === false ? -1 : 1));
          return q;
        },
        limit: (n: number) => ((rows = rows.slice(0, n)), q),
        range: (from: number, to: number) => ((rows = rows.slice(from, to + 1)), q),
        maybeSingle: async () => answer(rows[0] ?? null),
        then: (done: (v: unknown) => unknown) => done(answer(rows)),
      };
      return q;
    },
  } as unknown as SupabaseClient;
}

const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
const live = (over: Partial<LiveRow> = {}, hours = 0.1) => ({ ...liveRow(over), updated_at: ago(hours) });
const game = (id: string, savedHours: number, playedHours = savedHours + 4, cashOut = 30) => ({
  id,
  created_at: ago(savedHours),
  played_at: ago(playedHours),
  date_label: "12 Mar 2027",
  duration_label: "4h 00m",
  blinds_label: "",
  total_pot: 40,
  game_players: [
    { player_name: "Ann", buy_in: "20", cash_out: String(cashOut), food: "0" },
    { player_name: "Bob", buy_in: "20", cash_out: String(40 - cashOut), food: "0" },
  ],
});

const calendar = (date: string): NextGameData => ({
  confirmedOptionIds: [],
  options: [night(date)],
  rsvps: [],
  lockedDates: [date],
  voters: [],
  lastPointsNight: "",
});

describe("what to show", () => {
  beforeEach(() => {
    cache.next = calendar("2027-03-19");
    cache.shared = { games: [], avatarMap: {} };
  });
  const show = (tables: Tables, now = NOW) => whatToShow(fakeDb(tables), "a", now);

  it("puts a running game first, skipping test, saved, old and broken rows", async () => {
    const answer = await show({
      live_games: [
        live({ id: "test", meta: { test: true } }),
        live({ id: "done" }),
        live({ id: "broken", timer: null }),
        live({ id: "stale" }, 19),
        live({ id: "real" }, 1),
      ],
      games: [game("done", 0.5)],
    });
    expect(answer).toMatchObject({ show: "game", id: "real" });
  });

  it("then the winner for two hours, under the same id", async () => {
    const tables = { live_games: [live()], games: [game("g1", 1.9)] };
    expect(await show(tables)).toMatchObject({ show: "winner", id: "g1", title: "Ann won the night", money: "+£10" });
    expect(await show({ games: [game("g1", 2.1)] })).toMatchObject({ show: "next" });
  });

  it("gives a points night its winner, then moves on", async () => {
    const points = (savedHours: number) => ({
      id: "g1", created_at: ago(savedHours), played_at: ago(savedHours + 3), minutes: 180, location: "", starting_chips: 1000,
      players: [{ name: "Ann", stacks: 1, chips: 2500 }, { name: "Bob", stacks: 1, chips: 500 }, { name: "Cat", stacks: 1, chips: 0, out: 1 }],
    });
    expect(await show({ live_games: [live()], points_nights: [points(0.1)] })).toMatchObject({
      show: "winner", id: "g1", title: "Ann won the night", money: "3 points", others: [{ name: "Bob" }, { name: "Cat" }],
    });
    cache.next = { ...calendar("2027-03-12"), lastPointsNight: "2027-03-12" };
    expect(await show({ points_nights: [points(2.1)] })).toMatchObject({ show: "next", word: "Soon" });
  });

  it("never announces an old night that's only just been typed in, or a deleted game", async () => {
    expect((await show({ games: [game("old", 0.1, 24 * 30)] })).show).toBe("next");
    expect((await show({ games: [game("g1", 0.1)], deleted_games: [{ game_id: "g1" }] })).show).toBe("next");
  });

  it("shows the next night when nobody came out ahead, with tonight gone", async () => {
    cache.next = calendar("2027-03-12");
    expect(await show({})).toMatchObject({ word: "Tonight", tonight: true });
    expect(await show({ games: [game("g1", 0.1, 2, 20)] })).toMatchObject({ show: "next", word: "Soon", tonight: false });
    cache.shared.games = [{ date: "12 Mar 2027" }];
    expect(await show({})).toMatchObject({ word: "Soon" });
  });

  it("throws rather than guess", async () => {
    for (const table of ["live_games", "games"])
      await expect(whatToShow(fakeDb({ live_games: [live()] }, table), "a", NOW)).rejects.toThrow();
    cache.next = null;
    await expect(show({})).rejects.toThrow();
  });

  it("goes by the UK day either side of midnight", async () => {
    // British Summer Time: 23:30 UTC on the 10th is already the 11th.
    cache.next = calendar("2027-06-11");
    expect(await show({}, new Date("2027-06-10T22:30:00Z"))).toMatchObject({ word: "Tomorrow", tonight: false });
    expect(await show({}, new Date("2027-06-10T23:30:00Z"))).toMatchObject({ word: "Tonight", tonight: true });
  });

  it("goes by the UK day either side of the clocks changing", async () => {
    cache.next = calendar("2027-03-28");
    expect(await show({}, new Date("2027-03-27T23:30:00Z"))).toMatchObject({ word: "Tomorrow" });
    expect(await show({}, new Date("2027-03-28T01:30:00Z"))).toMatchObject({ word: "Tonight" });
    cache.next = calendar("2027-11-01");
    // The clocks went back on 31 October, so 23:30 UTC is still the 31st.
    expect(await show({}, new Date("2027-10-31T23:30:00Z"))).toMatchObject({ word: "Tomorrow" });
  });

  it("still calls it tonight until 6am after a locked-in night", async () => {
    cache.next = calendar("2027-06-18");
    const tables = {
      polls: [{ id: "p", weekend_start_date: "2027-01-01", confirmed_option_id: null }],
      poll_options: [{ id: "o", poll_id: "p", game_date: "2027-06-11" }],
      push_sends: [{ kind: "game-confirmed", ref: "2027-06-11" }],
    };
    // 05:59 and 06:00 in London.
    expect(await show(tables, new Date("2027-06-12T04:59:00Z"))).toMatchObject({ word: "Friday", tonight: true });
    expect(await show(tables, new Date("2027-06-12T05:00:00Z"))).toMatchObject({ tonight: false });
    cache.shared.games = [{ date: "11 Jun 2027" }];
    expect(await show(tables, new Date("2027-06-12T00:30:00Z"))).toMatchObject({ tonight: false });
  });
});
