import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { dealTv } from "@/lib/tv-screens";
import { fakeTvDb } from "@/lib/tv-screens.fake";

const { getUser, isAdminDb, service, whatToShow } = vi.hoisted(() => ({ getUser: vi.fn(), isAdminDb: vi.fn(), service: vi.fn(), whatToShow: vi.fn() }));
vi.mock("@/lib/groups/who", async () => {
  const { NextResponse } = await import("next/server");
  const no = (status: number, error: string) => ({ no: NextResponse.json({ ok: false, error }, { status }) });
  return { requireHost: async (words: string) => ((await getUser()).data.user === null ? no(401, "Log in first.") : (await isAdminDb()) ? { sb: service(), userId: "host", group: { id: "a", name: "A" } } : no(403, words)) };
});
vi.mock("@/lib/supabase/service", () => ({ createSupabaseServiceClient: service }));
vi.mock("@/lib/tv-show", () => ({ whatToShow }));

import { DELETE, GET, POST } from "./route";

const SHOW = { show: "next", word: "FRIDAY" };
let db: ReturnType<typeof fakeTvDb>;

const request = (method: string, body?: unknown, type = "application/json") =>
  new NextRequest("https://poker.example/api/tv/screens", { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": type } }) });
const read = async (res: Promise<Response>) => {
  const r = await res;
  return { status: r.status, cache: r.headers.get("cache-control"), body: await r.json() };
};
/** A TV showing five cards. */
async function waiting(n = 1) {
  const dealt = await dealTv(db.sb, { key: String(n).padStart(64, "0"), address: "a", userAgent: "TCL", now: new Date() });
  if (!dealt.ok) throw new Error(dealt.error);
  return dealt.code;
}
const wrongFor = (code: string) => [...code].reverse().join("");

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = fakeTvDb();
  service.mockReset().mockImplementation(() => db.sb);
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "host", email: "host@example.test" } } });
  isAdminDb.mockReset().mockResolvedValue(true);
  whatToShow.mockReset().mockResolvedValue(SHOW);
});

describe("hosts only", () => {
  const all = [() => GET(), () => POST(request("POST", { cards: "K742A" })), () => DELETE(request("DELETE", { id: "x" }))];
  it("turns away someone logged out", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    for (const call of all) expect(await read(call())).toMatchObject({ status: 401, body: { ok: false } });
    expect(service).not.toHaveBeenCalled();
  });
  it("turns away a player", async () => {
    isAdminDb.mockResolvedValue(false);
    for (const call of all) expect(await read(call())).toMatchObject({ status: 403, body: { error: "Only a host can put the game on the TV." } });
    expect(service).not.toHaveBeenCalled();
  });
});

describe("connecting a TV", () => {
  it("connects the one holding those five, small letters and all", async () => {
    const code = await waiting();
    const res = await read(POST(request("POST", { cards: code.toLowerCase() })));
    expect(res).toMatchObject({ status: 200, cache: "no-store", body: { ok: true, tv: { name: "TCL TV", on: true, seen: "On now" }, showing: SHOW } });
    expect(db.tables.push_sends).toHaveLength(0);
    expect(await read(GET())).toMatchObject({ status: 200, body: { ok: true, tvs: [res.body.tv], showing: SHOW } });
  });
  it("still connects when what's showing can't be worked out", async () => {
    whatToShow.mockRejectedValue(new Error("boom"));
    expect(await read(POST(request("POST", { cards: await waiting() })))).toMatchObject({ status: 200, body: { ok: true, showing: null } });
  });
  it("lets only one of two taps win", async () => {
    const cards = await waiting();
    const both = await Promise.all([POST(request("POST", { cards })), POST(request("POST", { cards }))]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 404]);
  });
  it("needs JSON", async () => {
    const cards = await waiting();
    expect(await read(POST(request("POST", { cards }, "text/plain")))).toMatchObject({ status: 415 });
    expect(db.tables.tv_screens[0].confirmed_at).toBeNull();
  });
  it("gives ten wrong tries, and then not even the right cards", async () => {
    const cards = await waiting();
    for (let i = 0; i < 10; i++) {
      expect(await read(POST(request("POST", { cards: wrongFor(cards) })))).toMatchObject({ status: 404, body: { error: "No TV's holding those five." } });
    }
    expect(await read(POST(request("POST", { cards })))).toMatchObject({ status: 429, body: { error: "Too many tries. Give it ten minutes." } });
    expect(db.tables.tv_screens[0].confirmed_at).toBeNull();
  });
  it("refuses when the limit can't be read", async () => {
    db = fakeTvDb({ missing: ["push_sends"] });
    const cards = await waiting();
    expect(await read(POST(request("POST", { cards })))).toMatchObject({ status: 503 });
    expect(db.tables.tv_screens[0].confirmed_at).toBeNull();
  });
  it("says so when the table isn't there yet, without using up a try", async () => {
    db = fakeTvDb({ missing: ["tv_screens"] });
    for (const call of [GET(), POST(request("POST", { cards: "K742A" }))]) {
      expect(await read(call)).toMatchObject({ status: 503, body: { error: "The TV isn't set up yet." } });
    }
    expect(db.tables.push_sends).toHaveLength(0);
  });
});

describe("forgetting a TV", () => {
  it("takes it off the list", async () => {
    const connected = await read(POST(request("POST", { cards: await waiting() })));
    expect(await read(DELETE(request("DELETE", { id: connected.body.tv.id })))).toMatchObject({ status: 200, body: { ok: true } });
    expect((await read(GET())).body.tvs).toEqual([]);
  });
  it("won't take something that isn't one of ours", async () => {
    expect(await read(DELETE(request("DELETE", { id: "1 or 1=1" })))).toMatchObject({ status: 400 });
    expect(await read(DELETE(request("DELETE", { id: 7 })))).toMatchObject({ status: 400 });
  });
});
