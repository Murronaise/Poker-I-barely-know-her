// The real timed jobs, against two made-up groups that share a member. The
// pretend database refuses nothing by itself, like the real one with the
// server's key, and the pretend phones keep every alert they're sent.
//
//   Alpha (Toby's): Ann hosts, Bob plays      Hilltop: Bob hosts, Cat plays

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { createRsvpActionToken, verifyRsvpActionToken } from "@/lib/rsvp-action-token";
import { GROUP_ONE as A } from "./service";

const B = "00000000-0000-4000-8000-000000000002";
const CODE = "hilltop-code";
type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let broken: (table: string, group: string | null) => boolean;
let asking: string | null;

type Buzz = { to: string; title: string; body: string; url: string; type?: string; tag?: string; rsvpToken?: string };
const buzzes = vi.hoisted(() => [] as Buzz[]);
vi.mock("web-push", () => ({ default: { sendNotification: async (to: { endpoint: string }, payload: string) => void buzzes.push({ to: to.endpoint.split("/").pop()!, ...JSON.parse(payload) }) } }));
vi.mock("next/cache", () => ({ revalidateTag: () => {}, unstable_cache: (load: unknown) => load }));
const head = vi.hoisted(() => ({ code: null as string | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(head.code ? { "x-poker-group": head.code } : {}) }));
vi.mock("@/lib/bank-holidays", async (real) => ({ ...(await real<object>()), loadBankHolidays: async () => new Map() }));
vi.mock("@/lib/supabase/server", async () => {
  const { createGroupClient } = await import("./service");
  // Reads as somebody looking in would. Only Toby's group is open to that.
  return { createSupabaseServerClient: async (group = A) => Object.assign(createGroupClient(group), { auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: asking ? { id: asking } : null } }) } }) };
});

const members = () => db.group_members.filter((m) => m.user_id && !m.left_at);
const VIEWS: Record<string, () => Row[]> = {
  group_people: () => members().map((m) => ({ group_id: m.group_id, user_id: m.user_id, player_name: m.display_name, is_admin: m.role !== "player" })),
  group_push_tokens: () => [],
  group_web_push_subscriptions: () => members().flatMap((m) => db.web_push_subscriptions.filter((s) => s.user_id === m.user_id).map((s) => ({ ...s, group_id: m.group_id }))),
  group_notification_preferences: () => [],
};
VIEWS.group_directory = VIEWS.group_people;

const TESTS: Record<string, (a: string, b: string) => boolean> = { eq: (a, b) => a === b, neq: (a, b) => a !== b, gt: (a, b) => a > b, gte: (a, b) => a >= b, lt: (a, b) => a < b, lte: (a, b) => a <= b, like: (a, b) => a.startsWith(b.replace(/[%*]$/, "")) };
function fits(row: Row, key: string, value: string): boolean {
  if (value === "is.null") return row[key] == null;
  if (value.startsWith("in.(")) return value.slice(4, -1).split(",").map((v) => v.replace(/"/g, "")).includes(String(row[key]));
  const [, how, what] = /^(\w+)\.([^]*)$/.exec(value)!;
  if (!TESTS[how]) throw new Error(`the pretend database doesn't know ${value}`);
  return row[key] != null && TESTS[how](String(row[key]), what);
}
const NOT_FILTERS = ["select", "order", "limit", "offset", "columns", "on_conflict"];
const pretend = async (address: string | URL, init: RequestInit = {}) => {
  const url = new URL(address);
  const one = new Headers(init.headers).get("accept")?.includes("vnd.pgrst.object");
  const say = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const table = url.pathname.replace("/rest/v1/", "");
  if (table === "rpc/is_drop_outs_timer" || table === "rpc/is_blind_alerts_timer") return say(JSON.parse(String(init.body)).p_key === "right");
  if (broken(table, url.searchParams.get("group_id")?.slice(3) ?? url.searchParams.get("id")?.slice(3) ?? null)) return say({ message: "Marcus's row is broken" }, 400);
  const all = VIEWS[table]?.() ?? (db[table] ??= []);
  const filters = [...url.searchParams].filter(([k]) => !NOT_FILTERS.includes(k) && !k.includes("."));
  const hits = all.filter((r) => filters.every(([k, v]) => fits(r, k, v)));
  const back = (rows: Row[], status = 200) => {
    const got = rows.map((r) => ({
      ...r,
      ...(table === "games" ? { game_players: db.game_players.filter((p) => p.game_id === r.id && (url.searchParams.get("game_players.group_id")?.slice(3) ?? p.group_id) === p.group_id) } : {}),
    }));
    return one ? (got.length === 1 ? say(got[0], status) : say({ code: "PGRST116", details: `The result contains ${got.length} rows`, message: "not one" }, 406)) : say(got, status);
  };
  const method = init.method ?? "GET";
  if (method === "POST") {
    const rows = ([JSON.parse(String(init.body))].flat() as Row[]).map((r) => (table === "calendar_links" ? { key: `${r.user_id}`.replace(/\D/g, "").padEnd(64, "0"), ...r } : r));
    if (table === "push_sends" && rows.some((r) => all.some((x) => x.group_id === r.group_id && x.kind === r.kind && x.ref === r.ref))) return say({ code: "23505", message: "already there" }, 409);
    if (table === "cron_runs") db.cron_runs = [];
    db[table].push(...rows);
    return back(rows, 201);
  }
  if (method === "PATCH") for (const r of hits) Object.assign(r, JSON.parse(String(init.body)));
  if (method === "DELETE") db[table] = db[table].filter((r) => !hits.includes(r));
  return back(hits.map((r) => ({ ...r })));
};

const id = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const ANN = id(1), BOB = id(2), CAT = id(3);
const NAMES: Record<string, string> = { [ANN]: "Ann", [BOB]: "Bob", [CAT]: "Cat" };
const night = (group: string, gameId: string, day: string, owes: string, owed: string, amount: number) => {
  db.games.push({ id: gameId, group_id: group, played_at: `${day}T19:30:00Z`, date_label: day, duration_label: "4h", blinds_label: "", small_blind: 0.1, big_blind: 0.2, location: "x", total_pot: 40, chip_discrepancy_pence: 0, tournament: null, banker: null, food_payer: null });
  for (const [name, out] of [[owes, 20 - amount], [owed, 20 + amount]] as const) db.game_players.push({ group_id: group, game_id: gameId, player_name: name, buy_in: 20, cash_out: out, food: 0, is_guest: false });
};
/** One date in the year's calendar, with who's said what. */
const date = (group: string, day: string, votes: Record<string, string>, lockedIn = true) => {
  const g = group === A ? "a" : "b";
  if (!db.polls.some((p) => p.id === `poll-${g}`)) db.polls.push({ id: `poll-${g}`, group_id: group, notes: "Yearly Calendar 2026", weekend_start_date: "2026-01-01", status: "open", confirmed_option_id: null });
  db.poll_options.push({ id: `${g}-${day}`, group_id: group, poll_id: `poll-${g}`, game_date: day, start_time: "19:30:00", label: "Friday" });
  for (const [who, response] of Object.entries(votes)) db.rsvps.push({ group_id: group, poll_id: `poll-${g}`, poll_option_id: `${g}-${day}`, user_id: who, response, updated_at: "2026-11-01T10:00:00Z" });
  if (lockedIn) db.push_sends.push({ group_id: group, kind: "game-confirmed", ref: day, sent_at: "2026-11-01T10:00:00Z" });
};

const cron = async (job: string, secret = "job-secret") => {
  const { GET } = (await import(`../../app/api/cron/${job}/route.ts`)) as { GET: (r: NextRequest) => Promise<Response> };
  return GET(new NextRequest(`http://x/api/cron/${job}`, { headers: { authorization: `Bearer ${secret}` } }));
};
const timer = async (job: string) => {
  const { POST } = (await import(`../../app/api/cron/${job}/route.ts`)) as { POST: (r: NextRequest) => Promise<Response> };
  return POST(new NextRequest(`http://x/api/cron/${job}`, { method: "POST", headers: { authorization: "Bearer right" } }));
};
const to = (who: string) => buzzes.filter((b) => b.to === who).sort((a, b) => a.url.localeCompare(b.url));
const at = (when: string) => vi.setSystemTime(new Date(when));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-key");
  vi.stubEnv("CRON_SECRET", "job-secret");
  vi.stubEnv("VAPID_PRIVATE_KEY", "key");
  vi.stubGlobal("fetch", pretend);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  buzzes.length = 0;
  broken = () => false;
  asking = null;
  head.code = null;
  const member = (n: number, group: string, who: string, role: string) => ({ id: id(n), group_id: group, user_id: who, display_name: NAMES[who], role, left_at: null });
  db = {
    groups: [
      { id: A, name: "Alpha", link_code: "alpha-code", signed_out_can_view: true, closes_at: null, settings: {} },
      { id: B, name: "Hilltop", link_code: CODE, signed_out_can_view: false, closes_at: null, settings: { currency: "EUR", weeks: "every", days: [2, 5], holidays: "none" } },
    ],
    group_members: [member(11, A, ANN, "host"), member(12, A, BOB, "player"), member(21, B, BOB, "host"), member(22, B, CAT, "player")],
    users: [{ user_id: ANN, is_admin: true }, { user_id: BOB, is_admin: false }, { user_id: CAT, is_admin: false }],
    web_push_subscriptions: [ANN, BOB, CAT].map((u) => ({ endpoint: `https://push/${NAMES[u]}`, user_id: u, p256dh: "p", auth: "a" })),
  };
  for (const t of ["games", "game_players", "game_settlements", "deleted_games", "player_aliases", "polls", "poll_options", "rsvps", "push_sends", "live_games", "blind_alerts", "night_changes", "app_settings", "cron_runs", "calendar_links", "points_nights"]) db[t] = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the morning job", () => {
  it("asks each group about its own night, even on the same date", async () => {
    at("2026-11-06T08:00:00Z");
    date(A, "2026-11-06", { [ANN]: "yes", [BOB]: "maybe" });
    date(B, "2026-11-06", { [CAT]: "yes" });
    expect(await (await cron("poll-housekeeping")).json()).toMatchObject({ ok: true, otherGroups: 1 });

    expect(to("Ann").map((b) => [b.title, b.url])).toEqual([["Poker tonight: 1 in so far", "/games/poll?date=2026-11-06"]]);
    expect(to("Cat").map((b) => [b.title, b.url])).toEqual([["Poker tonight: 1 in so far", `/g/${CODE}/games/poll?date=2026-11-06`]]);
    // In both, so one from each: named, with its own buttons, and neither takes the other's place.
    const bobs = to("Bob");
    expect(bobs.map((b) => b.title).sort()).toEqual(["Alpha: Poker tonight: 1 in so far", "Hilltop: Poker tonight: 1 in so far"]);
    expect(new Set(bobs.map((b) => b.type)).size).toBe(2);
    const answers = Object.fromEntries(bobs.map((b) => { const v = verifyRsvpActionToken(b.rsvpToken!); return [b.title.split(":")[0], v.ok && v.claims.o]; }));
    expect(answers).toEqual({ Alpha: ["a-2026-11-06"], Hilltop: ["b-2026-11-06"] });

    buzzes.length = 0;
    await cron("poll-housekeeping");
    expect(buzzes).toEqual([]);
  });

  it("only bothers the group that's playing", async () => {
    at("2026-11-06T08:00:00Z");
    date(B, "2026-11-06", {});
    await cron("poll-housekeeping");
    expect(new Set(buzzes.map((b) => b.to))).toEqual(new Set(["Bob", "Cat"]));
    expect(buzzes.every((b) => b.url.startsWith("/rsvp/"))).toBe(true);
  });

  it("goes by each group's own rule for locking a night in, and tells only them", async () => {
    at("2026-11-04T08:00:00Z");
    db.app_settings.push({ group_id: B, key: "auto_confirm", value: { quorum: 2, windowDays: 7 } });
    date(A, "2026-11-06", { [ANN]: "yes", [BOB]: "yes" }, false);
    date(B, "2026-11-06", { [BOB]: "yes", [CAT]: "yes" }, false);
    await cron("poll-housekeeping");
    expect(db.push_sends.filter((p) => p.kind === "game-confirmed").map((p) => p.group_id)).toEqual([B]);
    expect(to("Ann")).toEqual([]);
    expect(to("Cat")).toHaveLength(1);
  });

  it("asks a group that plays every week, midweek too, about this week", async () => {
    at("2026-11-09T08:00:00Z"); // A Monday: Toby's next weekend is the last one of the month
    date(A, "2026-11-27", {}, false);
    date(B, "2026-11-10", {}, false);
    date(B, "2026-11-13", {}, false);
    await cron("poll-housekeeping");
    expect(to("Cat").map((b) => [b.title, b.body])).toEqual([["Poker nights coming up", expect.stringContaining("Tue 10 – Fri 13 Nov")]]);
    expect(to("Ann").map((b) => b.body).join()).toContain("27 Nov");
    expect(to("Ann").map((b) => b.body).join()).not.toContain("13 Nov");
    // The nudge to post it on WhatsApp goes to that group's host.
    const nudges = buzzes.filter((b) => b.title.includes("WhatsApp"));
    expect(nudges.map((b) => [b.to, b.url]).sort()).toEqual([["Ann", "/admin"], ["Bob", `/g/${CODE}/admin`]]);
  });

  it("tells a group's own host about a game that was never ended", async () => {
    at("2026-11-07T08:00:00Z");
    db.live_games.push({ id: "live-b", group_id: B, updated_at: "2026-11-07T01:00:00Z", state: {} });
    await cron("poll-housekeeping");
    expect(buzzes.map((b) => [b.to, b.url])).toEqual([["Bob", `/g/${CODE}/games/live-b`]]);
  });

  it("carries on with the rest when one group goes wrong, and gives nothing away about it", async () => {
    at("2026-11-06T08:00:00Z");
    date(A, "2026-11-06", {});
    date(B, "2026-11-06", {});
    broken = (table, group) => table === "groups" && group === B;
    const said = await (await cron("poll-housekeeping")).json();
    expect(said.ok).toBe(false);
    expect(to("Ann").map((b) => b.title)).toEqual(expect.arrayContaining(["Poker tonight: 0 in so far", "Scheduled job failed"]));
    const report = to("Ann").find((b) => b.title === "Scheduled job failed")!.body;
    expect(report).toContain("1 other group had a problem");
    expect(JSON.stringify([said, report, db.cron_runs])).not.toMatch(/Marcus|Hilltop|Bob|Cat/);
    expect(to("Cat")).toEqual([]);
  });

  it("leaves a closed group alone, but not one that's only closing", async () => {
    at("2026-11-06T08:00:00Z");
    date(B, "2026-11-06", {});
    db.groups[1].closes_at = "2026-11-05T00:00:00Z";
    await cron("poll-housekeeping");
    expect(buzzes).toEqual([]);
    db.groups[1].closes_at = "2026-11-10T00:00:00Z";
    await cron("poll-housekeeping");
    expect(to("Cat")).toHaveLength(1);
  });

  it("doesn't tell somebody who's left", async () => {
    at("2026-11-06T08:00:00Z");
    date(B, "2026-11-06", {});
    db.group_members[3].left_at = "2026-11-01";
    await cron("poll-housekeeping");
    expect(to("Cat")).toEqual([]);
  });
});

describe("the money reminders", () => {
  beforeEach(() => {
    at("2026-11-23T10:00:00Z");
    night(A, "night-a", "2026-11-06", "Bob", "Ann", 10);
    night(B, "night-b", "2026-11-07", "Cat", "Bob", 15);
  });

  it("asks each person for what they owe in that group, in its own money", async () => {
    await cron("settlement-reminders");
    expect(to("Ann")).toEqual([]);
    expect(to("Bob").map((b) => [b.title, b.url])).toEqual([["Alpha: Poker settle-up", "/games/history/night-a?tab=payments"]]);
    expect(to("Bob")[0].body).toContain("£10");
    expect(to("Cat").map((b) => [b.title, b.url])).toEqual([["Poker settle-up", `/g/${CODE}/games/history/night-b?tab=payments`]]);
    expect(to("Cat")[0].body).toContain("€15");
  });

  it("only sends Toby's own group's money anywhere else", async () => {
    vi.stubEnv("REMINDER_WEBHOOK_URL", "http://db/hook");
    const posted: string[] = [];
    vi.stubGlobal("fetch", async (address: string | URL, init?: RequestInit) => (String(address).endsWith("/hook") ? (posted.push(String(init?.body)), new Response("")) : pretend(address, init)));
    const said = JSON.stringify(await (await cron("settlement-reminders")).json());
    expect(posted).toHaveLength(1);
    expect(posted[0]).toContain("Bob");
    expect(posted[0] + said).not.toMatch(/Cat|€/);
  });
});

it("announces each group's own champion of the quarter", async () => {
  at("2027-01-02T08:30:00Z");
  for (const [n, day] of ["2026-10-09", "2026-10-16", "2026-11-06", "2026-11-13", "2026-12-04"].entries()) {
    night(A, `a${n}`, day, "Bob", "Ann", 10);
    night(B, `b${n}`, day, "Bob", "Cat", 10);
  }
  await cron("quarterly-wrap");
  expect(to("Ann").map((b) => [/Ann/.test(b.title + b.body), /Cat/.test(b.title + b.body), b.url.startsWith("/recap/")])).toEqual([[true, false, true]]);
  expect(to("Cat").map((b) => [/Ann/.test(b.title + b.body), /Cat/.test(b.title + b.body), b.url.startsWith(`/g/${CODE}/recap/`)])).toEqual([[false, true, true]]);
  expect(to("Bob")).toHaveLength(2);
  buzzes.length = 0;
  await cron("quarterly-wrap");
  expect(buzzes).toEqual([]);
});

describe("the two that call every minute or less", () => {
  it("tells the right group's host who's pulled out", async () => {
    at("2026-11-05T12:00:00Z");
    date(A, "2026-11-06", { [ANN]: "yes", [BOB]: "yes" });
    date(B, "2026-11-06", { [BOB]: "yes", [CAT]: "no" });
    db.night_changes.push({ id: 1, group_id: B, night: "2026-11-06", user_id: CAT, player_name: "Cat", came_in: false, at: "2026-11-05T11:58:00Z", due_at: "2026-11-05T11:59:00.000Z" });
    expect(await (await timer("drop-outs")).json()).toEqual({ ok: true, nights: 1 });
    expect(buzzes.map((b) => [b.to, b.url])).toEqual([["Bob", `/g/${CODE}/games/poll?date=2026-11-06&open=1`]]);
    expect(buzzes[0].title + buzzes[0].body).toContain("Cat");
    expect(buzzes[0].title).toContain("Hilltop");
  });

  it("buzzes whoever's following the blinds, with the group's own money and link", async () => {
    at("2026-11-06T21:00:00Z");
    const state = { timer: { maxTime: 1200, endsAt: Date.now() + 600_000 }, blinds: { smallBlind: 0.5, bigBlind: 1, blindLevel: 2 } };
    db.live_games.push({ id: "live-b", group_id: B, updated_at: "2026-11-06T20:59:00Z", state });
    db.blind_alerts.push({ group_id: B, game_id: "live-b", user_id: CAT, last_key: "old", asked_at: "2026-11-06T20:00:00Z", due_at: null });
    const said = await (await timer("blind-alerts")).json();
    expect(said).toEqual({ ok: true, told: 1 });
    expect(buzzes.map((b) => [b.to, b.url])).toEqual([["Cat", `/g/${CODE}/games/live-b/watch`]]);
    expect(buzzes[0].title).toContain("€0.50 / €1");
    expect(buzzes[0].tag).not.toBe("blinds:live-b");
  });

  it("doesn't trouble a group with nothing waiting", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (address: string | URL, init?: RequestInit) => (asked.push(String(address)), pretend(address, init)));
    await timer("drop-outs");
    await timer("blind-alerts");
    expect(asked).toHaveLength(4); // the key, and whether anybody's waiting
  });
});

it("says whose night it is on the page an alert opens, and keeps to that group", async () => {
  at("2026-11-05T12:00:00Z");
  date(A, "2026-11-06", {});
  date(B, "2026-11-06", {});
  const Page = (await import("../../app/rsvp/[token]/page")).default;
  const open = async (who: string, option: string) => renderToStaticMarkup(await Page({ params: Promise.resolve({ token: createRsvpActionToken(who, [option], "2026-11-12") }) }));
  expect(await open(BOB, "b-2026-11-06")).toContain("Hilltop invites you to");
  const alpha = await open(BOB, "a-2026-11-06");
  expect(alpha).toContain("invited to");
  expect(alpha).not.toMatch(/Alpha|Hilltop/);
  // Not in that group, so nothing about it.
  expect(await open(ANN, "b-2026-11-06")).not.toContain("Hilltop");
  at("2026-11-08T12:00:00Z");
  expect(await open(BOB, "b-2026-11-06")).toContain(`href="/g/${CODE}/games/poll"`);
  expect(await open(BOB, "a-2026-11-06")).toContain('href="/games/poll"');
});

describe("the calendar", () => {
  const own = async (key: string) => (await import("../../app/api/calendar/[key]/route")).GET(new Request("http://x"), { params: Promise.resolve({ key }) });
  const feed = async (code: string | null) => {
    head.code = code;
    const { GET } = await import("../../app/api/calendar.ics/route");
    return GET(new NextRequest("http://x/api/calendar.ics", { headers: code ? { "x-poker-group": code } : {} }));
  };
  beforeEach(() => {
    at("2026-11-04T12:00:00Z");
    date(A, "2026-11-06", {});
    date(B, "2026-11-06", {});
    night(A, "night-a", "2026-10-30", "Bob", "Ann", 10);
    night(B, "night-b", "2026-10-31", "Bob", "Cat", 10);
  });

  it("is the same as ever at the address people already have", async () => {
    const res = await feed(null);
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).toContain("X-WR-CALNAME:Poker nights");
    expect(text).toContain("UID:poker-confirmed-2026-11-06@poker-tracker");
    expect(text).toContain("UID:poker-historical-night-a@poker-tracker");
    expect(text).toContain("SUMMARY:Poker night (confirmed)");
    expect(text).not.toMatch(/Hilltop|night-b|€/);
  });

  it("gives each member of another group an address of their own, the same one each time", async () => {
    asking = CAT;
    const first = (await feed(CODE)).headers.get("location")!;
    expect(first).toMatch(/^http:\/\/x\/api\/calendar\/[0-9a-f]{64}\.ics$/);
    expect((await feed(CODE)).headers.get("location")).toBe(first);
    asking = BOB;
    expect((await feed(CODE)).headers.get("location")).not.toBe(first);

    asking = null;
    const res = await own(first.split("/").pop()!);
    const text = (await res.text()).replace(/\r\n /g, "");
    expect(res.headers.get("cache-control")).toContain("private");
    expect(text).toContain("X-WR-CALNAME:Hilltop");
    expect(text).toContain("SUMMARY:Hilltop: poker night");
    expect(text).toContain("night-b");
    expect(text).not.toContain("night-a");
    // Its own ids, so the same date in Toby's calendar isn't overwritten.
    expect(text).not.toContain("UID:poker-confirmed-2026-11-06@");
  });

  it("stops when they leave, and can't be guessed", async () => {
    asking = CAT;
    const file = (await feed(CODE)).headers.get("location")!.split("/").pop()!;
    db.group_members[3].left_at = "2026-11-04";
    expect((await own(file)).status).toBe(404);
    for (const guess of ["", "x", "0".repeat(64), `${"f".repeat(64)}.ics`]) expect((await own(guess)).status).toBe(404);
  });

  it("isn't for anybody outside the group", async () => {
    asking = ANN;
    expect((await feed(CODE)).status).toBe(404);
    asking = null;
    const res = await feed(CODE);
    expect(res.headers.get("location")).toContain("/login?");
    expect(db.calendar_links).toEqual([]);
  });

  it("says try later, not gone, when it can't be read", async () => {
    asking = CAT;
    const file = (await feed(CODE)).headers.get("location")!.split("/").pop()!;
    for (const table of ["calendar_links", "games", "push_sends", "groups"]) {
      broken = (t) => t === table;
      expect((await own(file)).status, table).toBe(503);
    }
  });
});
