// The real server actions, called by the wrong people. Two made-up groups and a
// pretend database that, like the real one with the server's key, refuses
// nothing by itself: if any of these get through, it's the code's fault.
//
// Add each action here as it moves over (see ungrouped.test.ts).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GROUP_ONE as A } from "./service";

const B = "00000000-0000-4000-8000-000000000002";
type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let asking: string | null;
let code: string | null;
/** What the database was asked to decide, and what it says back. */
let decided: Row[] = [];
let says: Record<string, unknown> = {};

vi.mock("next/headers", () => ({ headers: async () => new Headers(code ? { "x-poker-group": code } : {}) }));
vi.mock("next/cache", () => ({ revalidateTag: () => {}, unstable_cache: (load: unknown) => load }));
const told = vi.hoisted(() => [] as string[]);
vi.mock("@/lib/push", () => ({ sendPushToUsers: async (ids: string[]) => (told.push(...ids), { sent: ids.length, errors: [] }) }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: asking ? { id: asking, email: `${asking}@example.com` } : null } }) } }),
}));

const VIEWS: Record<string, () => Row[]> = {
  group_directory: () => db.group_members.filter((m) => m.user_id).map((m) => ({ group_id: m.group_id, user_id: m.user_id, player_name: m.display_name, is_admin: m.role !== "player" })),
};
VIEWS.group_people = VIEWS.group_directory;
VIEWS.group_push_tokens = () => [];
VIEWS.group_web_push_subscriptions = () => db.group_members.filter((m) => m.user_id && !m.left_at).map((m) => ({ group_id: m.group_id, user_id: m.user_id }));
VIEWS.group_notification_preferences = () => [];

/** Enough of the database's web interface to run the actions against. */
const pretend = (async (address: string, init: RequestInit = {}) => {
  const url = new URL(address);
  const say = (rows: unknown, status = 200) => new Response(JSON.stringify(rows), { status, headers: { "content-type": "application/json", "content-range": `0-0/${Array.isArray(rows) ? rows.length : 0}` } });
  if (url.pathname.startsWith("/storage/")) return say(JSON.parse(String(init.body ?? "{}")).paths?.map((path: string) => ({ path, signedURL: `/${path}` })) ?? []);
  const table = url.pathname.replace("/rest/v1/", "");
  if (table === "rpc/save_group_settings") {
    const { p_group, p_settings, p_name, p_open } = JSON.parse(String(init.body));
    Object.assign(db.groups.find((g) => g.id === p_group)!, { settings: p_settings, name: p_name, signed_out_can_view: p_open });
    return say(0);
  }
  if (table.startsWith("rpc/")) {
    const args = JSON.parse(String(init.body));
    decided.push({ fn: table.slice(4), ...args });
    return say(says[table.slice(4)] ?? {});
  }
  if (VIEWS[table] === undefined && !db[table]) db[table] = [];
  const all = VIEWS[table]?.() ?? db[table];
  const tests = [...url.searchParams].filter(([k]) => !["select", "order", "limit", "offset", "columns", "on_conflict"].includes(k) && !k.includes("."));
  const fits = (r: Row) => tests.every(([k, v]) => (v === "is.null" ? r[k] == null : v.startsWith("eq.") ? String(r[k]) === v.slice(3) : v.startsWith("in.(") ? v.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")).includes(String(r[k])) : false));
  const method = init.method ?? "GET";
  if (method === "POST") {
    const rows = [JSON.parse(String(init.body))].flat() as Row[];
    db[table].push(...rows);
    return say(rows, 201);
  }
  // A night brings its players, if the group's asked for on them as well.
  const theirs = url.searchParams.get("game_players.group_id")?.slice(3);
  const found = all.filter(fits).map((r) => (url.searchParams.get("select")?.includes("game_players(") ? { ...r, game_players: db.game_players.filter((p) => p.game_id === r.id && p.group_id === theirs) } : r));
  const from = Number(url.searchParams.get("offset") ?? 0);
  if (method === "PATCH") found.forEach((r) => Object.assign(r, JSON.parse(String(init.body))));
  if (method === "DELETE") db[table] = all.filter((r) => !fits(r));
  return method === "HEAD" ? new Response(null, { headers: { "content-range": `0-0/${found.length}` } }) : say(found.slice(from, from + Number(url.searchParams.get("limit") ?? 1000)));
}) as unknown as typeof fetch;

const night = (id: string, group: string, winner: string, loser: string) => {
  db.games.push({ id, group_id: group, played_at: "2026-08-07T19:30:00Z", date_label: "7 Aug 2026", duration_label: "4h", blinds_label: "10p/20p", location: "x", total_pot: 20 });
  db.game_players.push({ id: db.game_players.length, game_id: id, group_id: group, player_name: winner, buy_in: 10, cash_out: 15, food: 0, is_guest: false }, { id: db.game_players.length + 1, game_id: id, group_id: group, player_name: loser, buy_in: 10, cash_out: 5, food: 0, is_guest: false });
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "key");
  told.length = 0;
  decided = [];
  says = {};
  vi.stubGlobal("fetch", pretend);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const member = (group_id: string, user_id: string | null, display_name: string, role: string, left_at: string | null = null) => ({ id: `${group_id}-${display_name}`, group_id, user_id, display_name, role, left_at });
  db = {
    groups: [{ id: A, name: "Riverside", link_code: "riverside-code" }, { id: B, name: "Hilltop", link_code: "hilltop-code" }],
    group_members: [
      member(A, "nadia", "Nadia", "host"), member(A, "tom", "Tom", "player"), member(A, "priya", "Priya", "player"), member(A, "elin", "Elin", "host", "2026-09-01"),
      member(B, "marcus", "Marcus", "host"), member(B, "priya", "Priya", "cohost"), member(B, null, "Tom", "player"),
    ],
    games: [], game_players: [], game_settlements: [], deleted_games: [], app_settings: [], audit_log: [],
    game_photos: [{ id: 1, group_id: A, game_id: "river", storage_path: "river-photo.jpg", uploaded_by: "nadia" }],
  };
  db.polls = [{ id: "river-poll", group_id: A }, { id: "hill-poll", group_id: B }];
  db.poll_options = [{ id: "river-date", poll_id: "river-poll", group_id: A, game_date: "2999-01-04", start_time: "19:30" }, { id: "hill-date", poll_id: "hill-poll", group_id: B, game_date: "2999-01-04", start_time: "19:30" }];
  db.rsvps = [{ id: 1, group_id: A, poll_id: "river-poll", poll_option_id: "river-date", user_id: "tom", response: "yes" }];
  db.push_sends = []; db.night_changes = []; db.blind_alerts = [];
  db.live_games = [{ id: "river-live", group_id: A, updated_at: new Date().toISOString(), state: { players: [], blinds: {}, timer: {} } }];
  db.tv_screens = [{ id: "00000000-0000-4000-8000-0000000000aa", group_id: A, name: "Riverside TV", confirmed_at: "2026-12-01", forgotten_at: null }];
  night("river", A, "Tom", "Nadia");
  night("hill", B, "Tom", "Marcus");
});

const post = (body: object) => new NextRequest("https://site.example/api", { method: "POST", body: JSON.stringify(body) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const markPaid = async (gameId: string) => (await import("@/app/api/settlements/mark-paid/route")).POST(post({ gameId, playerName: "Tom" }));
const payOut = async (gameId: string) => (await import("@/app/api/payments/payouts/route")).POST(post({ gameId, playerName: "Nadia" }));
const settle = async () => (await import("@/app/api/payments/payouts/settle-difference/route")).POST(post({ playerName: "Tom", expectedNetPence: 0, gameId: "river" }));
const lockInRule = async () => (await import("@/app/api/admin/auto-confirm-settings/route")).POST(post({ quorum: 5, windowDays: 7 }));
const photos = async (id: string) => (await import("@/app/api/games/[id]/photos/route")).GET(new NextRequest("https://site.example/api"), params(id));
const removePhoto = async (id: string) => (await import("@/app/api/games/[id]/photos/route")).DELETE(new NextRequest("https://site.example/api?photo=1", { method: "DELETE" }), params(id));

const lockIn = async () => (await import("@/app/api/push/game-confirmed/route")).POST(post({ optionId: "river-date" }));
const callOff = async () => (await import("@/app/api/push/game-cancelled/route")).POST(post({ optionId: "river-date", notify: true }));
const results = async () => (await import("@/app/api/push/game-settled/route")).POST(post({ gameId: "river" }));
const best = async () => (await import("@/app/api/push/personal-best/route")).POST(post({ gameId: "river" }));
const tvLink = async () => (await import("@/app/api/tv/link/route")).POST(post({ gameId: "river-live" }));
const blinds = async () => (await import("@/app/api/live/blind-alerts/route")).POST(post({ gameId: "river-live", on: true }));
const tvs = async () => (await import("@/app/api/tv/screens/route")).GET();
const forget = async () => (await import("@/app/api/tv/screens/route")).DELETE(new NextRequest("https://site.example/api", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "00000000-0000-4000-8000-0000000000aa" }) }));
const dropOuts = async () => (await import("@/app/api/admin/drop-outs/route")).GET(new NextRequest("https://site.example/api?date=2999-01-04"));
const nudge = async () => (await import("@/app/api/push/vote-reminder/route")).POST(post({}));

const cohost = async (userId: string, makeAdmin = true) => (await import("@/app/api/admin/roles/route")).POST(post({ userId, makeAdmin }));
const oldNight = async () => (await import("@/app/api/admin/old-nights/route")).POST(post({ id: "old-abcdefghijkl", date: "2024-05-03", duration: "", players: [{ name: "Tom", buyIn: 10, cashOut: 20 }, { name: "Nadia", buyIn: 10, cashOut: 0 }], paidUp: true }));
const everything = async () => (await import("@/app/api/admin/export/route")).GET(new NextRequest("https://site.example/api"));
const json = (method: string, body: object) => new NextRequest("https://site.example/api", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const answers = async () => (await import("@/app/api/admin/answers/route")).GET();
const answerFor = async (playerName: string, optionId: string) => (await import("@/app/api/admin/answers/route")).POST(json("POST", { playerName, answers: [{ optionId, seen: null, response: "yes" }] }));
const tagline = async (name: string) => (await import("@/app/api/players/tagline/route")).POST(post({ name, tagline: "Hello" }));
const newCard = async (name: string, avatarUrl?: string) => (await import("@/app/api/players/card/route")).POST(json("POST", { name, avatarUrl }));
const newPicture = async (name: string) => (await import("@/app/api/players/card/route")).PUT(json("PUT", { name, avatarUrl: "https://db.example/storage/v1/object/public/avatars/x.webp" }));

const river = () => JSON.stringify(Object.values(db).map((rows) => rows.filter((r) => r.group_id === A)).filter((rows) => rows.length > 0));

describe("reaching into Riverside", () => {
  const actions = { "mark paid": () => markPaid("river"), "pay out": () => payOut("river"), "settle up": settle, "see photos": () => photos("river"), "remove a photo": () => removePhoto("river") };
  // Marcus runs Hilltop. Priya co-hosts it, and only plays at Riverside.
  for (const [who, user] of [["signed out", null], ["Hilltop's host", "marcus"], ["a Riverside player who hosts elsewhere", "priya"], ["someone who's left", "elin"]] as const) {
    for (const group of [null, "riverside-code", "hilltop-code", "no-such-code", "../riverside"]) {
      it(`${who}, asking for ${group ?? "no group"}`, async () => {
        [asking, code] = [user, group];
        const before = river();
        for (const [name, go] of Object.entries(actions)) {
          const res = await go();
          const allowed = name === "see photos" && user === "priya" && (group === null || group === "riverside-code");
          const body = await res.json();
          if (allowed) expect(body.photos).toHaveLength(1);
          // Asked for from Hilltop, the night simply has no photos there.
          else if (name === "see photos" && res.status === 200) expect(body.photos).toEqual([]);
          else if (name === "remove a photo" && res.status === 200) expect(group).toBe("hilltop-code");
          else expect([401, 403, 404, 409], `${name}: ${res.status}`).toContain(res.status);
        }
        if (!(user !== null && group === "hilltop-code")) expect([401, 403, 404]).toContain((await lockInRule()).status);
        expect(river()).toBe(before);
      });
    }
  }
});

describe("reaching into Riverside with alerts, votes and TVs", () => {
  for (const [who, user] of [["signed out", null], ["Hilltop's host", "marcus"], ["a Riverside player who hosts elsewhere", "priya"], ["someone who's left", "elin"]] as const) {
    for (const group of [null, "riverside-code", "hilltop-code"]) {
      it(`${who}, asking for ${group ?? "no group"}`, async () => {
        [asking, code] = [user, group];
        const before = river();
        // At Hilltop they're a real host there, so these are asked for and simply can't find it.
        for (const [name, go] of Object.entries({ lockIn, callOff, results, best, tvLink })) expect([401, 403, 404], name).toContain((await go()).status);
        const plays = user === "priya" && group !== "hilltop-code";
        if (!plays) expect([401, 404]).toContain((await blinds()).status);
        const hosts = user !== null && user !== "elin" && group === "hilltop-code";
        const [list, gone, out] = [await tvs(), await forget(), await dropOuts()];
        if (hosts) expect([(await list.json()).tvs, JSON.stringify((await out.json()).dropOuts ?? {}).includes("tom")]).toEqual([[], false]);
        else for (const res of [list, gone, out]) expect([401, 403, 404]).toContain(res.status);
        expect(river()).toBe(before);
        expect(told).toEqual([]);
      });
    }
  }

  it("a Hilltop reminder only reaches Hilltop", async () => {
    [asking, code] = ["marcus", "hilltop-code"];
    expect(await (await nudge()).json()).toMatchObject({ ok: true });
    expect([...told].sort()).toEqual(["marcus", "priya"]);
    expect(db.push_sends).toMatchObject([{ group_id: B, kind: "vote-reminder" }]);
  });

  it("a player can follow the blinds at their own table", async () => {
    [asking, code] = ["priya", null];
    expect((await blinds()).status).not.toBe(403);
  });

  it("a one-tap answer counts in the night's own group, and only for someone in it", async () => {
    const { createRsvpActionToken } = await import("@/lib/rsvp-action-token");
    const { POST } = await import("@/app/api/rsvp/quick/route");
    const answer = (user: string, nights: string[]) => POST(post({ token: createRsvpActionToken(user, nights, "2999-01-04"), response: "no" }));
    db.rsvps = [];
    expect((await answer("marcus", ["hill-date"])).status).toBe(200);
    expect(db.rsvps).toMatchObject([{ group_id: B, user_id: "marcus" }]);
    for (const [user, nights] of [["marcus", ["river-date"]], ["elin", ["river-date"]], ["priya", ["river-date", "hill-date"]]] as const) expect((await answer(user, [...nights])).status).toBe(410);
    expect(db.rsvps).toHaveLength(1);
  });
});

describe("reaching into Riverside with the host's own tools", () => {
  const TOM = "tom-0000000000";
  const RIVER_DATE = "00000000-0000-4000-8000-0000000000cc";
  beforeEach(() => {
    db.group_members.find((m) => m.group_id === A && m.user_id === "tom")!.user_id = TOM;
    db.poll_options.push({ id: RIVER_DATE, poll_id: "river-poll", group_id: A, game_date: "2999-01-06" });
  });
  for (const [who, user] of [["signed out", null], ["Hilltop's host", "marcus"], ["a Riverside player who hosts elsewhere", "priya"], ["someone who's left", "elin"]] as const) {
    for (const group of [null, "riverside-code", "hilltop-code"]) {
      it(`${who}, asking for ${group ?? "no group"}`, async () => {
        [asking, code] = [user, group];
        const before = river();
        const hosts = user !== null && user !== "elin" && group === "hilltop-code";
        // At Hilltop they may do these things, but never to Riverside's people or nights.
        expect([401, 403, 404]).toContain((await cohost(TOM)).status);
        expect([401, 403, 404]).toContain((await answerFor("Priya", RIVER_DATE)).status);
        for (const res of [await everything(), await answers()]) {
          if (hosts) expect(res.status).toBe(200);
          else expect([401, 403, 404]).toContain(res.status);
        }
        if (!hosts) for (const res of [await oldNight(), await newCard("Nobody"), await newPicture("Nadia"), await tagline("Nadia")]) expect([400, 401, 403, 404]).toContain(res.status);
        expect(river()).toBe(before);
      });
    }
  }

  it("a download only ever holds the one group", async () => {
    [asking, code] = ["marcus", "hilltop-code"];
    db.feedback = [{ id: 1, message: "to the app's owner" }];
    const { default: Zip } = await import("jszip");
    const zip = await Zip.loadAsync(await (await everything()).arrayBuffer());
    const all = (await Promise.all(Object.values(zip.files).map((f) => f.async("string")))).join("\n");
    expect(all).toContain("Marcus");
    expect(all).not.toMatch(/Nadia|river|00000000-0000-4000-8000-000000000001|app's owner/);
  });
});

describe("a second group's cards and co-hosts", () => {
  const card = (name: string) => db.group_members.find((m) => m.group_id === B && m.display_name === name);

  it("its host adds a player and changes their card, and Riverside's Tom is left alone", async () => {
    [asking, code] = ["marcus", "hilltop-code"];
    expect((await newCard("Wren")).status).toBe(200);
    expect(card("Wren")).toMatchObject({ group_id: B, avatar_url: null });
    expect((await newCard("Kit", "https://elsewhere.example/x.png")).status).toBe(400);
    expect(card("Kit")).toBeUndefined();
  });

  it("a co-host can't take the host's place away, and a new co-host is one only there", async () => {
    db.group_members.push({ id: "b-dana", group_id: B, user_id: "dana-000000000", display_name: "Dana", role: "player", left_at: null });
    db.group_members.find((m) => m.group_id === B && m.user_id === "marcus")!.user_id = "marcus-0000000";
    db.group_members.push({ id: "a-dana", group_id: A, user_id: "dana-000000000", display_name: "Dana", role: "player", left_at: null });
    [asking, code] = ["priya", "hilltop-code"];
    expect((await cohost("marcus-0000000", false)).status).toBe(403);
    expect(card("Marcus")?.role).toBe("host");
    expect((await cohost("dana-000000000")).status).toBe(200);
    expect([card("Dana")?.role, db.group_members.find((m) => m.id === "a-dana")?.role]).toEqual(["cohost", "player"]);
    expect((await cohost("dana-000000000", false)).status).toBe(200);
    expect(card("Dana")?.role).toBe("player");
  });

  it("nobody's given a login by a host answering for them", async () => {
    [asking, code] = ["marcus", "hilltop-code"];
    db.poll_options.push({ id: "00000000-0000-4000-8000-0000000000bb", poll_id: "hill-poll", group_id: B, game_date: "2999-01-05" });
    const res = await answerFor("Tom", "00000000-0000-4000-8000-0000000000bb");
    expect([res.status, (await res.json()).error]).toEqual([409, "Tom needs to be on the app before you can answer for them."]);
    expect(db.rsvps.filter((r) => r.group_id === B)).toEqual([]);
  });
});

describe("the right people still can", () => {
  it("Riverside's host, with or without the group in the address", async () => {
    for (const group of [null, "riverside-code"]) {
      [asking, code] = ["nadia", group];
      db.game_settlements = [];
      expect((await markPaid("river")).status).toBe(200);
      expect(db.game_settlements).toMatchObject([{ group_id: A, game_id: "river", player_key: "tom", settled_by: "nadia" }]);
      expect((await photos("river")).status).toBe(200);
    }
    expect((await lockInRule()).status).toBe(200);
    expect(db.app_settings).toMatchObject([{ group_id: A }]);
    expect((await markPaid("hill")).status).toBe(404);
  });

  it("a co-host in their own group, and it's kept there", async () => {
    [asking, code] = ["priya", "hilltop-code"];
    expect((await markPaid("hill")).status).toBe(200);
    expect(db.game_settlements).toMatchObject([{ group_id: B, game_id: "hill" }]);
    expect(db.audit_log).toMatchObject([{ group_id: B, actor_name: "Priya" }]);
  });
});

describe("a group's settings", () => {
  const change = async (body: object) => (await import("@/app/api/admin/group-settings/route")).POST(post(body));
  const group = (id: string) => db.groups.find((g) => g.id === id)!;

  for (const [who, user] of [["signed out", null], ["Hilltop's host", "marcus"], ["a Riverside player who hosts elsewhere", "priya"], ["a Riverside player", "tom"], ["someone who's left", "elin"]] as const) {
    it(`${who} can't change Riverside's`, async () => {
      for (const at of [null, "riverside-code"]) {
        [asking, code] = [user, at];
        const before = JSON.stringify(group(A));
        expect([401, 403, 404]).toContain((await change({ venue: "Mine now", banker: `${B}-Marcus` })).status);
        expect(JSON.stringify(group(A))).toBe(before);
      }
    });
  }

  it("a change is only what was sent, in the host's own group", async () => {
    group(B).settings = { currency: "EUR", banker: "somebody-who-left" };
    [asking, code] = ["marcus", "hilltop-code"];
    const before = JSON.stringify(group(A));
    expect((await change({ venue: "The Barn", group_id: A, id: A })).status).toBe(200);
    expect(group(B)).toMatchObject({ name: "Hilltop", settings: { currency: "EUR", venue: "The Barn" } });
    expect(JSON.stringify(group(A))).toBe(before);
    expect(db.audit_log).toMatchObject([{ group_id: B, entity_type: "settings", details: { venue: "The Barn" } }]);
    expect((await change({ buyIn: 0 })).status).toBe(400);
  });

  it("only the host decides who can look, and the first group's always open", async () => {
    [asking, code] = ["priya", "hilltop-code"];
    expect((await change({ venue: "Co-hosts can" })).status).toBe(200);
    expect((await change({ open: true })).status).toBe(403);
    expect(group(B).signed_out_can_view).toBe(false);
    asking = "marcus";
    expect((await change({ open: true })).status).toBe(200);
    expect(group(B).signed_out_can_view).toBe(true);
    [asking, code] = ["nadia", null];
    expect((await change({ open: false })).status).toBe(400);
  });
});

describe("people coming, going and taking over", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const ask = async (what: "answer" | "leave" | "host" | "close" | "link" | "remove" | "claim", body: object) => {
    const { POST } = (await import(`@/app/api/groups/${what}/route.ts`)) as { POST: (r: NextRequest) => Promise<Response> };
    return POST(json("POST", body));
  };
  const TOOLS = [["answer", { request: ID, yes: true }], ["close", { name: "Riverside" }], ["close", { keep: true }], ["link", {}], ["remove", { member: ID }]] as const;

  for (const [who, user] of [["signed out", null], ["Hilltop's host", "marcus"], ["a Riverside player who's a co-host elsewhere", "priya"], ["a Riverside player", "tom"], ["someone who's left", "elin"]] as const) {
    it(`${who} can't let people into Riverside or put them out, close it or change its link`, async () => {
      for (const at of [null, "riverside-code"]) {
        [asking, code] = [user, at];
        const before = river() + JSON.stringify(db.groups[0]);
        for (const [what, body] of TOOLS) expect([401, 403, 404], what).toContain((await ask(what, body)).status);
        expect(river() + JSON.stringify(db.groups[0])).toBe(before);
        expect(decided).toEqual([]);
        expect(told).toEqual([]);
      }
    });
  }

  it("nobody can leave, answer for or take over a group they're not in", async () => {
    for (const user of [null, "marcus", "elin"]) {
      [asking, code] = [user, "riverside-code"];
      expect([401, 404]).toContain((await ask("leave", {})).status);
      expect([401, 404]).toContain((await ask("host", { yes: true })).status);
      for (const wants of [true, false]) expect([401, 404]).toContain((await ask("claim", { ask: wants })).status);
    }
    expect(decided).toEqual([]);
  });

  it("the database is told who's really asking and which group, whatever's sent", async () => {
    [asking, code] = ["priya", "hilltop-code"];
    says = { answer_join: { user: "newcomer", name: "Tom" }, remove_member: { user: "x", name: "Tom" }, ask_for_host: { host: "marcus", name: "Priya" }, stop_claim: {}, leave_group: { name: "Priya" }, offer_host: { no: "host-only" } };
    const lies = { p_group: A, p_user: "marcus", group: A, user: "marcus" };
    expect((await ask("answer", { request: ID, yes: true, ...lies })).status).toBe(200);
    expect((await ask("host", { member: ID, money: true, ...lies })).status).toBe(403);
    expect((await ask("remove", { member: ID, ...lies })).status).toBe(200);
    expect((await ask("claim", { ask: true, ...lies })).status).toBe(200);
    expect((await ask("claim", { ask: false, ...lies })).status).toBe(200);
    expect((await ask("leave", lies)).status).toBe(200);
    expect(decided).toEqual([
      { fn: "answer_join", p_group: B, p_user: "priya", p_request: ID, p_yes: true },
      { fn: "offer_host", p_group: B, p_user: "priya", p_member: ID, p_money: true },
      { fn: "remove_member", p_group: B, p_user: "priya", p_member: ID },
      { fn: "ask_for_host", p_group: B, p_user: "priya" },
      { fn: "stop_claim", p_group: B, p_user: "priya" },
      { fn: "leave_group", p_group: B, p_user: "priya" },
    ]);
    // Whoever's been let in, the host who's been asked, then both hosts when one leaves. Not somebody who's been taken out.
    expect(told).toEqual(["newcomer", "marcus", "marcus", "priya"]);
  });

  it("a new link is only that group's", async () => {
    [asking, code] = ["marcus", "hilltop-code"];
    const { join } = (await (await ask("link", {})).json()) as { join: string };
    expect(join).toMatch(/^[2-9A-HJKMNP-TV-Z]{8}$/);
    expect(db.groups.map((g) => g.join_code)).toEqual([undefined, join]);
  });

  it("starting and joining need a login, and go by it", async () => {
    const start = async (body: object) => (await import("@/app/api/groups/start/route")).POST(json("POST", body));
    const join = async (body: object) => (await import("@/app/api/groups/join/route")).POST(json("POST", body));
    const nudge = async (body: object) => (await import("@/app/api/groups/nudge/route")).POST(json("POST", body));
    [asking, code] = [null, null];
    for (const res of [await start({}), await join({ code: "K7QM4XRT", name: "Kim" }), await nudge({ code: "K7QM4XRT" })]) expect(res.status).toBe(401);
    expect(decided).toEqual([]);
    asking = "kim";
    says = { join_group: { waiting: ID, group: A, name: "Tom" } };
    expect(await (await join({ code: "k7qm 4xrt", member: ID, user: "tom", p_user: "tom" })).json()).toEqual({ ok: true, waiting: true, name: "Tom" });
    expect(decided).toEqual([{ fn: "join_group", p_code: "K7QM4XRT", p_user: "kim", p_member: ID, p_name: null }]);
    expect(told).toEqual(["nadia"]);
    expect((await join({ code: "nope", member: ID })).status).toBe(404);
    // A form on another site can't do it for you.
    const form = new NextRequest("https://site.example/api", { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" });
    expect((await (await import("@/app/api/groups/join/route")).POST(form)).status).toBe(415);
  });

  it("only the app's owner makes codes for starting a group", async () => {
    const make = async () => (await import("@/app/api/groups/starters/route")).POST(json("POST", { note: "For Sam" }));
    db.groups[0].created_by = "nadia";
    for (const [user, status] of [[null, 401], ["marcus", 403], ["tom", 403], ["nadia", 200]] as const) {
      asking = user;
      code = null;
      expect((await make()).status, String(user)).toBe(status);
    }
    expect(db.start_codes).toHaveLength(1);
  });

  it("the door shows names and when they play: no money, no results, nowhere to turn up", async () => {
    says = { at_the_door: { id: A, name: "Riverside", colour: "blue", emblem: "club", closing: false, host: "Nadia", settings: { venue: "12 Mill Lane", buyIn: 50, banker: "m1", days: [4], weeks: "every" }, names: [{ id: ID, name: "Tom", taken: false, played: true, owes: 500 }] } };
    const { atTheDoor } = await import("./joining-db");
    expect(await atTheDoor("K7QM4XRT")).toEqual({ id: A, name: "Riverside", colour: "blue", emblem: "club", closing: false, host: "Nadia", days: [4], weeks: "every", names: [{ id: ID, name: "Tom", taken: false, played: true }] });
  });
});
