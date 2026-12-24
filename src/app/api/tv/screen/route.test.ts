import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeTvDb } from "@/lib/tv-screens.fake";
import { qrPath } from "@/lib/qr-path";

const { service, whatToShow } = vi.hoisted(() => ({ service: vi.fn(), whatToShow: vi.fn() }));
vi.mock("@/lib/groups/settings-db", async () => ({ loadGroupSettings: async () => (await import("@/lib/groups/settings")).THE_USUAL }));
vi.mock("@/lib/supabase/service", () => ({ createSupabaseServiceClient: service }));
vi.mock("@/lib/groups/service", () => ({ createGroupClient: (id: string) => ({ only: id }) }));
vi.mock("@/lib/tv-show", () => ({ whatToShow }));

import { GET, POST } from "./route";

const KEY = "ab".repeat(32);
const SHOW = { show: "next", word: "FRIDAY", people: [{ name: "Ann", photo: null }] };
let db: ReturnType<typeof fakeTvDb>;

const call = (method: "GET" | "POST", key: string | null = KEY, host = "poker.example") =>
  (method === "GET" ? GET : POST)(new NextRequest(`https://${host}/api/tv/screen`, { method, headers: { host, ...(key === null ? {} : { "x-tv-key": key }) } }));
const read = async (res: Promise<Response>) => {
  const r = await res;
  return { status: r.status, cache: r.headers.get("cache-control"), retry: r.headers.get("retry-after"), body: await r.json() };
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-23T20:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = fakeTvDb();
  service.mockReset().mockImplementation(() => db.sb);
  whatToShow.mockReset().mockResolvedValue(SHOW);
});

describe("a TV that isn't connected", () => {
  it.each([null, "", "xyz", KEY.toUpperCase(), KEY])("is told to deal (key %s)", async (key) => {
    expect(await read(call("GET", key))).toMatchObject({ status: 200, cache: "no-store", body: { v: "here", show: "deal" } });
    expect(whatToShow).not.toHaveBeenCalled();
  });
  it("can't deal without a proper key", async () => {
    expect(await read(call("POST", "nope"))).toMatchObject({ status: 400 });
    expect(db.tables.tv_screens).toHaveLength(0);
  });
  it("gets five cards and nothing about the group", async () => {
    const dealt = await read(call("POST"));
    expect(dealt).toMatchObject({ status: 200, cache: "no-store", body: { v: "here", show: "code", left: 600_000, look: { cloth: "christmas", cards: "christmas" } } });
    expect(Object.keys(dealt.body).sort()).toEqual(["cards", "left", "look", "qr", "show", "v"]);
    expect(dealt.body.cards).toHaveLength(5);
    expect((await read(call("GET"))).body).toEqual(dealt.body);
    expect(whatToShow).not.toHaveBeenCalled();
  });
  it("is told to deal once its cards run out", async () => {
    await call("POST");
    vi.setSystemTime(Date.now() + 600_000);
    expect((await read(call("GET"))).body.show).toBe("deal");
  });
});

describe("the QR code", () => {
  it.each([
    ["localhost:3311", "http://localhost:3311"],
    ["192.168.1.20:3000", "http://192.168.1.20:3000"],
    ["10.0.0.5", "http://10.0.0.5"],
    ["poker.example", "https://poker-i-barely-know-her.vercel.app"],
    ["localhost.evil.example", "https://poker-i-barely-know-her.vercel.app"],
  ])("asked for at %s goes to %s", async (host, origin) => {
    const { body } = await read(call("POST", KEY, host));
    const code = body.cards.map((c: string) => (c === "10" ? "T" : c)).join("");
    expect(body.qr).toEqual(qrPath(`${origin}/tv/${code}`));
  });
});

describe("a connected TV", () => {
  beforeEach(async () => {
    await call("POST");
    Object.assign(db.tables.tv_screens[0], { confirmed_at: new Date().toISOString(), group_id: "a" });
  });
  it("gets the game", async () => {
    expect(await read(call("GET"))).toMatchObject({ status: 200, cache: "no-store", body: { v: "here", ...SHOW } });
    // Its own group's, not whoever else is playing tonight.
    expect(whatToShow).toHaveBeenCalledWith({ only: "a" }, "a", expect.any(Date));
  });
  it("gets nothing once it's forgotten", async () => {
    db.tables.tv_screens[0].forgotten_at = new Date().toISOString();
    expect((await read(call("GET"))).body).toEqual({ v: "here", show: "deal" });
  });
  it("can't deal with the same key again", async () => {
    expect(await read(call("POST"))).toMatchObject({ status: 409 });
  });
  it("hears nothing private when something breaks", async () => {
    whatToShow.mockRejectedValue(new Error("password=hunter2"));
    const res = await read(call("GET"));
    expect(res).toMatchObject({ status: 503, cache: "no-store", body: { v: "here" } });
    expect(JSON.stringify(res.body)).not.toContain("hunter2");
  });
});

describe("trouble", () => {
  it("says to try again when the database can't be reached", async () => {
    service.mockImplementation(() => {
      throw new Error("not configured");
    });
    for (const method of ["GET", "POST"] as const) expect(await read(call(method))).toMatchObject({ status: 503, body: { v: "here" } });
  });
  it("says how long to wait after too many deals", async () => {
    for (let i = 0; i < 30; i++) await call("POST", String(i).padStart(64, "0"));
    expect(await read(call("POST"))).toMatchObject({ status: 429, retry: "3600" });
  });
});
