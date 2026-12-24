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

vi.mock("next/headers", () => ({ headers: async () => new Headers(code ? { "x-poker-group": code } : {}) }));
vi.mock("next/cache", () => ({ revalidateTag: () => {} }));
vi.mock("@/lib/push", () => ({ sendPushToUsers: async () => ({ sent: 0, errors: [] }) }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: asking ? { id: asking, email: `${asking}@example.com` } : null } }) } }),
}));

const VIEWS: Record<string, () => Row[]> = {
  group_directory: () => db.group_members.filter((m) => m.user_id).map((m) => ({ group_id: m.group_id, user_id: m.user_id, player_name: m.display_name })),
};
VIEWS.group_people = VIEWS.group_directory;

/** Enough of the database's web interface to run the actions against. */
const pretend = (async (address: string, init: RequestInit = {}) => {
  const url = new URL(address);
  const say = (rows: unknown, status = 200) => new Response(JSON.stringify(rows), { status, headers: { "content-type": "application/json", "content-range": `0-0/${Array.isArray(rows) ? rows.length : 0}` } });
  if (url.pathname.startsWith("/storage/")) return say(JSON.parse(String(init.body ?? "{}")).paths?.map((path: string) => ({ path, signedURL: `/${path}` })) ?? []);
  const table = url.pathname.replace("/rest/v1/", "");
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

const river = () => JSON.stringify(Object.values(db).map((rows) => rows.filter((r) => r.group_id === A)));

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
