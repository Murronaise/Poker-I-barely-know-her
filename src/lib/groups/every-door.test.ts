// Every server address there is, tried by the wrong people, with Hilltop's own ids in hand.
//
//   Riverside (Toby's): Nadia hosts, Tom plays      Hilltop: Marcus hosts, Dana plays
//
// The list of addresses comes from the files, so a new one fails here until it has an attack of
// its own. Each attack is also made by somebody who IS allowed: if nothing happens for them
// either, it isn't testing anything, and that fails too.

import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createRsvpActionToken } from "@/lib/rsvp-action-token";
import { pretendDb, type Row } from "./pretend-db";
import { GROUP_ONE as A } from "./service";

const B = "00000000-0000-4000-8000-000000000002";
const CODE = "hilltop-code";
const SECRET = /Marcus|Dana|Vic|Hilltop|Quarry Barn|hilltop-code|77\.77|6\s+Nov|Fri\s+6\b/i;
const id = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const [NADIA, TOM, MARCUS, DANA, LEFT, HILL_DATE, HILL_TV, HILL_ASK] = [1, 2, 3, 4, 5, 6, 7, 8].map(id);
const DAY = "2026-11-06";

let db: Record<string, Row[]>;
let asking: string | null;
let decided: string[];
const buzzed = vi.hoisted(() => [] as string[]);
const head = vi.hoisted(() => ({ code: null as string | null }));
vi.mock("web-push", () => ({ default: { sendNotification: async (to: { endpoint: string }) => void buzzed.push(to.endpoint) } }));
vi.mock("next/cache", () => ({ revalidateTag: () => {}, unstable_cache: (load: unknown) => load }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(head.code ? { "x-poker-group": head.code } : {}), cookies: async () => ({ getAll: () => [], get: () => undefined, set: () => {} }) }));
vi.mock("@/lib/bank-holidays", async (real) => ({ ...(await real<object>()), loadBankHolidays: async () => new Map([["2026-12-25", "Christmas Day"]]) }));
// What's drawn, without drawing it.
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(picture: unknown, how?: ResponseInit) {
      const words = (x: unknown): string => {
        if (x == null || typeof x === "boolean") return "";
        if (typeof x !== "object") return String(x);
        if (Array.isArray(x)) return x.map(words).join(" ");
        const { type, props } = x as { type?: unknown; props?: { children?: unknown } };
        return typeof type === "function" ? words(type(props)) : words(props?.children);
      };
      super(words(picture), { status: how?.status, headers: how?.headers });
    }
  },
}));
vi.mock("@/lib/supabase/server", async () => {
  const { createGroupClient } = await import("./service");
  const login = { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: asking ? { id: asking, email: `${asking}@example.com` } : null } }) };
  return { createSupabaseServerClient: async (group = A) => Object.assign(createGroupClient(group), { auth: login }) };
});
vi.mock("@/lib/supabase", async () => ({ supabase: (await import("./service")).createGroupClient(A), isSupabaseConfigured: true }));

const night = (group: string, gameId: string, venue: string, amount: number, winner: string, loser: string, third: string) => {
  db.games.push({ id: gameId, group_id: group, played_at: "2026-08-07T19:30:00Z", date_label: "7 Aug 2026", duration_label: "4h", blinds_label: "", small_blind: 0.1, big_blind: 0.2, location: venue, total_pot: amount * 3, chip_discrepancy_pence: 0, tournament: null, banker: null, food_payer: null });
  for (const [player_name, cash_out] of [[winner, amount * 2], [loser, 0], [third, amount]] as const) db.game_players.push({ group_id: group, game_id: gameId, player_name, buy_in: amount, cash_out, food: 0, is_guest: false });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-04T12:00:00Z"));
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-key");
  vi.stubEnv("VAPID_PRIVATE_KEY", "key");
  vi.stubGlobal("fetch", (address: string | URL, init?: RequestInit) => pretendDb(db, undefined, (fn, args) => {
    decided.push(`${fn} ${JSON.stringify(args)}`);
    return fn === "save_group_settings" ? 0 : {};
  }, (_url, init) => {
    decided.push("photos");
    return (JSON.parse(typeof init.body === "string" ? init.body : "{}").paths ?? []).map((path: string) => ({ path, signedURL: `/Hilltop-photo-${path}` }));
  })(address, init));
  for (const quiet of ["error", "warn", "log"] as const) vi.spyOn(console, quiet).mockImplementation(() => {});
  buzzed.length = 0;
  decided = [];
  const member = (n: number, group_id: string, user_id: string, display_name: string, role: string, left_at: string | null = null) => ({ id: id(n), group_id, user_id, display_name, role, left_at, joined_at: "2026-01-01", avatar_url: null, tagline: null });
  const people: [string, string][] = [[NADIA, "Nadia"], [TOM, "Tom"], [MARCUS, "Marcus"], [DANA, "Dana"], [LEFT, "Elin"]];
  db = {
    groups: [
      { id: A, name: "Riverside", link_code: "riverside-code", signed_out_can_view: true, closes_at: null, settings: {}, created_by: NADIA, next_host: null },
      { id: B, name: "Hilltop", link_code: CODE, signed_out_can_view: false, closes_at: null, settings: { currency: "EUR" }, created_by: MARCUS, next_host: null },
    ],
    group_members: [member(11, A, NADIA, "Nadia", "host"), member(12, A, TOM, "Tom", "player"), member(21, B, MARCUS, "Marcus", "host"), member(22, B, DANA, "Dana", "player"), member(23, B, LEFT, "Elin", "cohost", "2026-09-01")],
    users: people.map(([user_id, player_name]) => ({ user_id, player_name, is_admin: user_id === NADIA, outside: false })),
    web_push_subscriptions: people.map(([user_id, n]) => ({ endpoint: `https://push/${n}`, user_id, p256dh: "p", auth: "a" })),
    polls: [{ id: "hill-poll", group_id: B, notes: "Yearly Calendar 2026", weekend_start_date: "2026-01-01", status: "open", confirmed_option_id: null }],
    poll_options: [{ id: HILL_DATE, group_id: B, poll_id: "hill-poll", game_date: DAY, start_time: "19:30:00", label: "Friday" }],
    rsvps: [{ group_id: B, poll_id: "hill-poll", poll_option_id: HILL_DATE, user_id: DANA, response: "yes", updated_at: "2026-11-01T10:00:00Z", created_at: "2026-11-01T10:00:00Z" }],
    live_games: [{ id: "hill-live", group_id: B, updated_at: "2026-11-04T11:59:00Z", version: 1, state: { players: [{ name: "Marcus", buyIn: 77.77 }], timer: { maxTime: 1200, endsAt: null }, blinds: { smallBlind: 0.5, bigBlind: 1, blindLevel: 1 } } }],
    game_photos: [{ id: 1, group_id: B, game_id: "hill", storage_path: "x.jpg", uploaded_by: MARCUS, width: 4, height: 3 }],
    tv_screens: [{ id: HILL_TV, group_id: B, name: "Hilltop's telly", confirmed_at: "2026-11-01", forgotten_at: null, last_seen_at: "2026-11-04T11:59:00Z" }],
    night_changes: [{ id: 1, group_id: B, night: DAY, user_id: DANA, player_name: "Dana", came_in: false, at: "2026-11-04T10:00:00Z", due_at: null }],
    audit_log: [], games: [], game_players: [], app_settings: [], push_sends: [],
  };
  night(A, "river", "Riverside Hall", 10, "Tom", "Priya", "Nadia");
  night(B, "hill", "Quarry Barn", 77.77, "Vic", "Dana", "Marcus");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type Try = { first?: () => void; body?: object | (() => object); query?: string; params?: Record<string, string>; /** Who it works for, if not the host. */ by?: string };
const year = { params: { year: "2026" } };

/** What to send, by file and method. */
const DOORS: Record<string, Try> = {
  "account/export GET": {},
  "admin/answers GET": {},
  "admin/answers POST": { body: { playerName: "Dana", answers: [{ optionId: HILL_DATE, seen: { response: "yes", addedBy: null }, response: "no" }] } },
  "admin/auto-confirm-settings POST": { body: { quorum: 5, windowDays: 7 } },
  "admin/drop-outs GET": { query: `date=${DAY}` },
  "admin/export GET": {},
  "admin/group-settings POST": { body: { name: "Hilltop Two" } },
  "admin/invites POST": { body: { playerName: "Newcomer" } },
  "admin/old-nights POST": { body: { id: "old-abcdefghijkl", date: "2024-05-03", duration: "", players: [{ name: "Marcus", buyIn: 10, cashOut: 20 }, { name: "Dana", buyIn: 10, cashOut: 0 }], paidUp: true, sure: true } },
  "admin/roles POST": { body: { userId: DANA, makeAdmin: true } },
  "games/[id]/photos GET": { params: { id: "hill" } },
  "games/[id]/photos DELETE": { params: { id: "hill" }, query: "photo=1" },
  "games/[id]/photos POST": { params: { id: "hill" } },
  "groups/answer POST": { body: { request: HILL_ASK, yes: true } },
  "groups/claim POST": { body: { ask: true }, by: DANA },
  "groups/close POST": { body: { name: "Hilltop" } },
  "groups/host POST": { body: { member: id(22), money: true } },
  "groups/leave POST": { by: DANA },
  "groups/link POST": {},
  "groups/mine GET": {},
  "groups/remove POST": { body: { member: id(22) } },
  "live/blind-alerts GET": { query: "gameId=hill-live" },
  "live/blind-alerts POST": { body: { gameId: "hill-live", on: true } },
  "payments/payouts POST": { body: { gameId: "hill", playerName: "Vic" } },
  "payments/payouts/settle-difference POST": { body: { gameId: "hill", playerName: "Vic", expectedNetPence: 7777 } },
  "players/card POST": { body: { name: "New Face" } },
  "players/card PUT": { body: { name: "Dana", avatarUrl: "http://db/storage/v1/object/public/avatars/x.webp" } },
  "players/tagline POST": { body: { name: "Dana", tagline: "Hello" } },
  "polls/initialize-calendar POST": { body: { year: 2027 } },
  "push/game-cancelled POST": { body: { optionId: HILL_DATE, notify: true }, first: () => db.push_sends.push({ group_id: B, kind: "game-confirmed", ref: DAY, sent_at: "2026-11-01T10:00:00Z" }) },
  "push/game-confirmed POST": { body: { optionId: HILL_DATE } },
  "push/game-settled POST": { body: { gameId: "hill" } },
  "push/personal-best POST": { body: { gameId: "hill" } },
  "push/vote-reminder POST": { body: { force: true } },
  "settlements/mark-paid POST": { body: { gameId: "hill", playerName: "Dana" } },
  "share/awards/[year] GET": year,
  "share/game-poster/[id] GET": { params: { id: "hill" } },
  "share/game/[id] GET": { params: { id: "hill" } },
  "share/podium/[year] GET": year,
  "share/poll-poster GET": {},
  "share/poll GET": {},
  "share/rivalry GET": { query: "a=Marcus&b=Dana", first: () => [2, 3, 4, 5, 6].forEach((n) => night(B, `hill-${n}`, "Quarry Barn", 77.77, "Vic", "Dana", "Marcus")) },
  "share/wrap/[year]/[quarter] GET": { params: { year: "2026", quarter: "q3" } },
  "tv/link POST": { body: { gameId: "hill-live" } },
  "tv/screens GET": {},
  "tv/screens DELETE": { body: { id: HILL_TV } },
};

/** Where being in a group isn't the question, and what is. */
const OTHER_WAYS_IN: Record<string, string> = {
  "account/delete POST": "only ever your own login (delete-account.test.ts)",
  "admin/feedback PATCH": "the app's owner, for the app's own inbox",
  "bank-holidays/sunday-playable GET": "public dates",
  "calendar.ics GET": "every.test.ts",
  "calendar/[key] GET": "the key says whose (every.test.ts)",
  "client-error POST": "says nothing back",
  "feedback POST": "goes to the app's owner",
  "groups/join POST": "for people who aren't in yet (break-in.test.ts)",
  "groups/nudge POST": "for people who are waiting (break-in.test.ts)",
  "groups/start POST": "makes a new one (break-in.test.ts)",
  "groups/starters GET": "whether a start code works",
  "groups/starters POST": "the app's owner (break-in.test.ts)",
  "invites/use POST": "the link's own code (invites.test.ts)",
  "keep-login POST": "your own login",
  "push/test POST": "your own phone",
  "rsvp/quick POST": "a signed link (below)",
  "server-time GET": "the time",
  "signup/check-existing-player POST": "Toby's group's names, after signing up",
  "track-visit POST": "below",
  "tv/[id] GET": "a signed link",
  "tv/screen GET": "the TV's own key",
  "tv/screen POST": "the TV's own key",
  "tv/screens POST": "the five cards on the TV, for the asker's own group",
};

const api = join(__dirname, "../../app/api");
const found = (readdirSync(api, { recursive: true }) as string[]).filter((f) => /route\.tsx?$/.test(f)).flatMap((f) => {
  const text = readFileSync(join(api, f), "utf8"), name = f.split(sep).slice(0, -1).join("/");
  if (name.startsWith("cron/")) return []; // the timers, below
  return [...text.matchAll(/^export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/gm)].map((m) => `${name} ${m[1]}`);
});

it("every address has an attack, or a reason it doesn't need one", () => {
  expect([...Object.keys(DOORS), ...Object.keys(OTHER_WAYS_IN)].sort()).toEqual(found.sort());
});

function picture() {
  const form = new FormData(), file = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], "a.jpg", { type: "image/jpeg" });
  for (const [k, v] of Object.entries({ full: file(), small: file(), width: "4", height: "3" })) form.set(k, v);
  return form;
}

async function knock(door: string, who: string | null, code: string | null) {
  asking = who;
  head.code = code;
  const [name, method] = door.split(" "), { body, query, params } = DOORS[door];
  const file = join(api, name, "route");
  const route = await import(/* @vite-ignore */ file + (name.startsWith("share/") ? ".tsx" : ".ts"));
  const sent = name.endsWith("photos") && method === "POST" ? picture() : method === "GET" ? undefined : JSON.stringify(typeof body === "function" ? body() : (body ?? {}));
  const req = new NextRequest(`http://x/api?${query ?? ""}`, { method, body: sent, headers: { ...(typeof sent === "string" ? { "content-type": "application/json" } : {}), ...(code ? { "x-poker-group": code } : {}) } });
  const res: Response = await route[method](req, { params: Promise.resolve(params ?? {}) });
  const raw = Buffer.from(await res.arrayBuffer());
  let said = raw.toString("utf8");
  if (raw.subarray(0, 2).toString() === "PK") {
    const zip = await (await import("jszip")).default.loadAsync(raw);
    said = (await Promise.all(Object.values(zip.files).map((f) => f.async("string")))).join("\n");
  }
  // A name they typed themselves, said back, is no secret.
  const typed = (body as { playerName?: string } | undefined)?.playerName;
  return { status: res.status, said: typed && !res.ok ? said.replaceAll(typed, "") : said };
}
const hilltops = () => JSON.stringify(Object.entries(db).map(([t, rows]) => [t, rows.filter((r) => (t === "groups" ? r.id : r.group_id) === B)]).filter(([, rows]) => rows.length > 0));
const reached = () => buzzed.filter((e) => /Marcus|Dana/.test(e));

it.each(Object.keys(DOORS))("%s", async (door) => {
  DOORS[door].first?.();
  for (const code of [CODE, null]) {
    for (const [name, who] of [["signed out", null], ["another group's host", NADIA], ["another group's player", TOM], ["somebody who's left", LEFT]] as const) {
      const before = hilltops();
      buzzed.length = 0;
      decided = [];
      const { status, said } = await knock(door, who, code);
      const how = `${name}, at ${code ? "Hilltop's" : "Toby's"} address`;
      expect(said, how).not.toMatch(SECRET);
      expect(hilltops(), how).toBe(before);
      expect(reached(), how).toEqual([]);
      expect(decided.filter((d) => d === "photos" || d.includes(B)), how).toEqual([]);
      // Your own list of groups is the one thing that's the same at any address.
      if (code && door !== "groups/mine GET") expect([401, 403, 404], how).toContain(status);
    }
  }
  // And it does do something for the person it's for.
  const before = hilltops();
  buzzed.length = 0;
  decided = [];
  const { said, status } = await knock(door, DOORS[door].by ?? MARCUS, CODE);
  if (process.env.SHOW) process.stdout.write(`${door} ${status} ${said.replace(/\s+/g, " ").slice(0, 300)}\n`);
  expect([200, 409]).toContain(status); // 409: "not everybody's paid", which only somebody inside gets told
  expect({ did: status === 409 || SECRET.test(said) || hilltops() !== before || reached().length > 0 || decided.some((d) => d === "photos" || d.includes(B)) || /"ok":true/.test(said) }).toEqual({ did: true });
});

it("nothing on a timer runs without its key", async () => {
  const jobs = readdirSync(join(api, "cron"));
  expect(jobs.length).toBeGreaterThan(7);
  vi.stubEnv("CRON_SECRET", "job-secret");
  const before = JSON.stringify(db);
  vi.stubGlobal("fetch", async () => new Response("false", { headers: { "content-type": "application/json" } }));
  for (const job of jobs) {
    const route = await import(/* @vite-ignore */ join(api, "cron", job, "route.ts"));
    for (const method of ["GET", "POST"].filter((m) => route[m])) for (const key of [null, "Bearer ", "Bearer wrong", "job-secret"]) {
      const res: Response = await route[method](new NextRequest("http://x/api", { method, headers: key ? { authorization: key } : {} }));
      expect(res.status, `${job} ${method} ${key}`).toBe(401);
    }
  }
  expect(JSON.stringify(db)).toBe(before);
});

it("a signed answer only counts for the person and group it was made for", async () => {
  const { POST } = await import("../../app/api/rsvp/quick/route");
  const answer = (token: string) => POST(new NextRequest("http://x", { method: "POST", body: JSON.stringify({ token, response: "yes" }) }));
  const before = hilltops();
  for (const who of [NADIA, TOM, LEFT]) expect((await answer(createRsvpActionToken(who, [HILL_DATE], DAY))).status).toBe(410);
  const real = createRsvpActionToken(DANA, [HILL_DATE], DAY);
  const [claims, mark] = real.split(".");
  const swapped = Buffer.from(Buffer.from(claims, "base64url").toString().replace(DANA, MARCUS)).toString("base64url");
  expect((await answer(`${swapped}.${mark}`)).status).toBe(401);
  expect(hilltops()).toBe(before);
  expect((await answer(real)).status).toBe(200);
});

it("Toby's visits page and crash reports don't say what goes on in another group", async () => {
  asking = DANA;
  head.code = CODE;
  const ask = (path: string, code: string | null) => ({ method: "POST", body: JSON.stringify({ path, message: "It broke" }), headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 (iPhone)", host: "poker.example", "x-forwarded-for": "1.2.3.4", ...(code ? { "x-poker-group": code } : {}) } });
  const visit = (await import("../../app/api/track-visit/route")).POST;
  await visit(new Request("http://x", ask("/profile/marcus", CODE)));
  expect(db.site_visits ?? []).toEqual([]);
  await visit(new Request("http://x", ask("/stats", null)));
  expect(db.site_visits).toHaveLength(1);

  const crash = (await import("../../app/api/client-error/route")).POST;
  await crash(new NextRequest("http://x", ask(`/g/${CODE}/profile/marcus`, CODE)));
  const told = JSON.stringify(vi.mocked(console.error).mock.calls.filter(([w]) => w === "[client-error]"));
  expect(told).toContain("/profile in another group");
  expect(told).not.toMatch(/marcus|hilltop/i);
});

it("two Toms, and somebody who's in both groups: nothing's added together", async () => {
  const pictures = ["share/podium/[year] GET", "share/awards/[year] GET", "share/wrap/[year]/[quarter] GET"];
  const ours = await Promise.all(pictures.map((p) => knock(p, NADIA, null)));
  // Hilltop gets a Tom of its own, and Nadia plays there too.
  const member = (n: number, user_id: string | null, display_name: string) => ({ id: id(n), group_id: B, user_id, display_name, role: "player", left_at: null, joined_at: "2026-01-01", avatar_url: null, tagline: null });
  db.group_members.push(member(24, null, "Tom"), member(25, NADIA, "Nadia"));
  night(B, "hill-toms", "Quarry Barn", 77.77, "Tom", "Nadia", "Vic");
  for (const [i, p] of pictures.entries()) {
    expect(await knock(p, NADIA, null)).toEqual(ours[i]);
    const theirs = await knock(p, NADIA, CODE);
    expect(theirs.said).toMatch(/77\.77/);
    expect(theirs.said).not.toMatch(/£|\b10\.00/);
  }
  const mine = async (code: string | null) => (await knock("account/export GET", NADIA, code)).said;
  expect(await mine(null)).toMatch(/Riverside Hall/);
  expect(await mine(null)).not.toMatch(SECRET);
  expect(await mine(CODE)).toMatch(/Quarry Barn/);
  expect(await mine(CODE)).not.toMatch(/Riverside/);
});
