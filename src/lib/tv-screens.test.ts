import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseTvCode } from "./tv-code";
import {
  CODE_MS, DEALS_PER_HOUR, MOST_WAITING, TRIES_PER_WINDOW, connectTv, dealCards, dealTv, forgetTv, hashTvAddress, hashTvKey, isMissingTable, listTvs, lookUpTv,
  takeTry, tvName,
} from "./tv-screens";
import { qrPath } from "./qr-path";
import { fakeTvDb } from "./tv-screens.fake";

const NOW = new Date("2026-12-23T20:00:00Z");
const after = (ms: number) => new Date(NOW.getTime() + ms);
const MIN = 60_000;
const key = (n: number) => n.toString(16).padStart(64, "0");
const UA = "Mozilla/5.0 (Linux; Android 12; TCL) BrowseHere";

beforeEach(() => vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key"));

async function deal(sb: SupabaseClient, k = key(1), now = NOW, address = "203.0.113.7") {
  const dealt = await dealTv(sb, { key: k, address, userAgent: UA, now });
  if (!dealt.ok) throw new Error(dealt.error);
  return dealt;
}
const connect = (sb: SupabaseClient, code: string, now = NOW) => connectTv(sb, { code, groupId: "a", userId: "host", now });

describe("dealing", () => {
  it("deals five different cards", () => {
    for (let i = 0; i < 200; i++) expect(parseTvCode(dealCards())).not.toBeNull();
  });
  it("stores neither the key nor the address", async () => {
    const { sb, tables } = fakeTvDb();
    await deal(sb);
    const saved = JSON.stringify(tables.tv_screens);
    expect(saved).not.toContain(key(1));
    expect(saved).not.toContain("203.0.113.7");
    expect(tables.tv_screens[0].group_id).toBeNull(); // nobody's yet
    expect(tables.tv_screens[0]).toMatchObject({ key_hash: hashTvKey(key(1)), name: "TCL TV" });
    expect(tables.tv_screens[0].address_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it("gives the same five to the same key while they last, then refuses it", async () => {
    const { sb, tables } = fakeTvDb();
    const first = await deal(sb);
    expect(await deal(sb, key(1), after(5 * MIN))).toEqual(first);
    expect(await dealTv(sb, { key: key(1), address: "a", userAgent: UA, now: after(CODE_MS) })).toMatchObject({ ok: false, status: 409 });
    expect(tables.tv_screens).toHaveLength(1);
  });
  it("copes with one key asking twice at once", async () => {
    const { sb, tables } = fakeTvDb();
    const [a, b] = await Promise.all([deal(sb), deal(sb)]);
    expect(a.code).toBe(b.code);
    expect(tables.tv_screens).toHaveLength(1);
  });
  it("deals again when another TV's holding those cards", async () => {
    const { sb, tables } = fakeTvDb({ takenInserts: 2 });
    await deal(sb);
    expect(tables.tv_screens).toHaveLength(1);
  });
  it("gives up after a few goes", async () => {
    const { sb } = fakeTvDb({ takenInserts: 99 });
    expect(await dealTv(sb, { key: key(1), address: "a", userAgent: UA, now: NOW })).toMatchObject({ ok: false, status: 503 });
  });
  it(`stops an address at ${DEALS_PER_HOUR} an hour, and says how long to wait`, async () => {
    const { sb, tables } = fakeTvDb();
    for (let i = 0; i < DEALS_PER_HOUR; i++) await deal(sb, key(i), after(i * 1000));
    const no = await dealTv(sb, { key: key(99), address: "203.0.113.7", userAgent: UA, now: after(MIN) });
    expect(no).toMatchObject({ ok: false, status: 429, retryAfter: 3540 });
    expect(tables.tv_screens).toHaveLength(DEALS_PER_HOUR);
    await deal(sb, key(100), after(MIN), "198.51.100.1"); // someone else is fine
    await deal(sb, key(101), after(61 * MIN)); // and so is an hour later
  });
  it("holds the limit when they all arrive at once", async () => {
    const { sb, tables } = fakeTvDb();
    await Promise.all(Array.from({ length: DEALS_PER_HOUR + 20 }, (_, i) => dealTv(sb, { key: key(i), address: "a", userAgent: UA, now: NOW })));
    expect(tables.tv_screens.length).toBeLessThanOrEqual(DEALS_PER_HOUR);
  });
  it("counts one home as one address, whichever of its own it uses", () => {
    const same = (a: string, b: string) => hashTvAddress(a) === hashTvAddress(b);
    expect(same("2001:db8:12:34:aaaa:bbbb:cccc:dddd", "2001:0DB8:0012:0034::1")).toBe(true);
    expect(same("2001:db8::1", "2001:db8:0:0:9:9:9:9")).toBe(true);
    expect(same("::ffff:203.0.113.7", "203.0.113.7")).toBe(true);
    expect(same("2001:db8:12:34::1", "2001:db8:12:35::1")).toBe(false);
    expect(same("203.0.113.7", "203.0.113.8")).toBe(false);
    for (const odd of ["unknown", "", ":::", "1:2:3:4:5:6:7:8:9::1"]) expect(hashTvAddress(odd)).toMatch(/^[0-9a-f]{64}$/);
  });
  it(`never has more than ${MOST_WAITING} waiting, however many addresses ask`, async () => {
    const { sb, tables } = fakeTvDb();
    for (let i = 0; i < MOST_WAITING; i++) await deal(sb, key(i), NOW, `198.51.100.${i}`);
    expect(await dealTv(sb, { key: key(999), address: "a", userAgent: UA, now: NOW })).toMatchObject({ ok: false, status: 429, retryAfter: 600 });
    await connect(sb, String(tables.tv_screens[0].code));
    await deal(sb, key(1000), NOW, "a"); // a connected one makes room
    await deal(sb, key(1001), after(CODE_MS), "a"); // and so does running out
  });
  it("clears away cards nobody tapped after two hours, but never a connected TV", async () => {
    const { sb, tables } = fakeTvDb();
    await connect(sb, (await deal(sb, key(1))).code);
    await deal(sb, key(2));
    await deal(sb, key(3), after(121 * MIN));
    expect(tables.tv_screens.map((r) => r.key_hash)).toEqual([hashTvKey(key(1)), hashTvKey(key(3))]);
  });
});

describe("what a key is good for", () => {
  it("is nothing for a key that's never dealt", async () => {
    expect(await lookUpTv(fakeTvDb().sb, key(1), NOW)).toEqual({ state: "neither" });
  });
  it("waits for ten minutes, then runs out", async () => {
    const { sb } = fakeTvDb();
    const { code } = await deal(sb);
    expect(await lookUpTv(sb, key(1), after(CODE_MS - 1))).toMatchObject({ state: "waiting", code });
    expect(await lookUpTv(sb, key(1), after(CODE_MS))).toEqual({ state: "neither" });
    expect(await connect(sb, code, after(CODE_MS))).toBeNull();
  });
  it("stays connected for good, until it's forgotten", async () => {
    const { sb, tables } = fakeTvDb();
    await connect(sb, (await deal(sb)).code);
    expect(await lookUpTv(sb, key(1), after(90 * 86_400_000))).toEqual({ state: "connected", groupId: "a" });
    await forgetTv(sb, String(tables.tv_screens[0].id), NOW);
    expect(await lookUpTv(sb, key(1), NOW)).toEqual({ state: "neither" });
    expect(await dealTv(sb, { key: key(1), address: "a", userAgent: UA, now: NOW })).toMatchObject({ ok: false, status: 409 });
    expect(await listTvs(sb, NOW)).toEqual([]);
  });
  it("notes it was seen at most once a minute", async () => {
    const { sb, tables } = fakeTvDb();
    await deal(sb);
    await lookUpTv(sb, key(1), NOW);
    await lookUpTv(sb, key(1), after(MIN - 1));
    expect(tables.tv_screens[0].last_seen_at).toBe(NOW.toISOString());
    await lookUpTv(sb, key(1), after(MIN));
    expect(tables.tv_screens[0].last_seen_at).toBe(after(MIN).toISOString());
  });
});

describe("connecting", () => {
  it("blanks the address and records who did it", async () => {
    const { sb, tables } = fakeTvDb();
    const { code } = await deal(sb);
    expect(await connect(sb, code)).toMatchObject({ name: "TCL TV", on: true, seen: "On now" });
    expect(tables.tv_screens[0]).toMatchObject({ confirmed_by: "host", confirmed_at: NOW.toISOString(), address_hash: null });
  });
  it("can't be won twice", async () => {
    const { sb } = fakeTvDb();
    const { code } = await deal(sb);
    const both = await Promise.all([connect(sb, code), connect(sb, code)]);
    expect(both.filter(Boolean)).toHaveLength(1);
  });
  it("finds nothing for the wrong cards", async () => {
    const { sb } = fakeTvDb();
    const { code } = await deal(sb);
    expect(await connect(sb, [...code].reverse().join(""))).toBeNull();
  });
});

describe("the host's list", () => {
  it("is newest first, saying when each was last on, in UK time", async () => {
    const { sb, tables } = fakeTvDb();
    const before = new Date("2026-12-18T20:00:00Z");
    await connect(sb, (await deal(sb, key(1), before)).code, before);
    await connect(sb, (await deal(sb, key(2))).code);
    tables.tv_screens[1].last_seen_at = after(-150_000).toISOString();
    expect(await listTvs(sb, NOW)).toMatchObject([{ on: true, seen: "On now" }, { on: false, seen: "Last on 18 December" }]);
    tables.tv_screens[1].last_seen_at = after(-151_000).toISOString();
    expect((await listTvs(sb, NOW))[0]).toMatchObject({ on: false, seen: "Last on 23 December" });
  });
  it("knows when the table isn't there yet", async () => {
    const { sb } = fakeTvDb({ missing: ["tv_screens"] });
    await expect(listTvs(sb, NOW)).rejects.toSatisfy(isMissingTable);
  });
});

describe("wrong tries", () => {
  it(`allows ${TRIES_PER_WINDOW} in ten minutes for each host`, async () => {
    const { sb, tables } = fakeTvDb();
    for (let i = 0; i < TRIES_PER_WINDOW; i++) expect(await takeTry(sb, "host", NOW)).toHaveProperty("handBack");
    expect(await takeTry(sb, "host", NOW)).toBe("limited");
    expect(tables.push_sends).toHaveLength(TRIES_PER_WINDOW);
    expect(await takeTry(sb, "other", NOW)).toHaveProperty("handBack");
    expect(await takeTry(sb, "host", after(10 * MIN))).toHaveProperty("handBack");
  });
  it("doesn't count one handed back", async () => {
    const { sb, tables } = fakeTvDb();
    for (let i = 0; i < 25; i++) {
      const go = await takeTry(sb, "host", NOW);
      if (typeof go === "string") throw new Error(go);
      await go.handBack();
    }
    expect(tables.push_sends).toHaveLength(0);
  });
  it("can't be got round by guessing all at once", async () => {
    const { sb } = fakeTvDb();
    const goes = await Promise.all(Array.from({ length: 30 }, () => takeTry(sb, "host", NOW)));
    expect(goes.filter((g) => typeof g !== "string")).toHaveLength(TRIES_PER_WINDOW);
  });
  it("is refused if the limit can't be read", async () => {
    expect(await takeTry(fakeTvDb({ missing: ["push_sends"] }).sb, "host", NOW)).toBe("unknown");
  });
});

describe("names and the QR code", () => {
  it.each([
    ["Mozilla/5.0 (Linux; Android 12; BeyondTV) AppleWebKit/537.36 TCL BrowseHere", "TCL TV"],
    ["Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36", "Samsung TV"],
    ["Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36", "LG TV"],
    ["Mozilla/5.0 (Linux; Android 10; BRAVIA 4K UR2) AppleWebKit/537.36", "Sony TV"],
    ["Opera/9.80 (Linux mips; U) Presto/2.12 NETTV/4.3", "Philips TV"],
    ["Mozilla/5.0 (Linux; VIDAA; Hisense) AppleWebKit/537.36", "Hisense TV"],
    ["Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7233) AppleWebKit/537.36 Silk/80", "Fire TV"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140", "Laptop"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", "Laptop"],
    ["Mozilla/5.0 (X11; Linux x86_64) Firefox/140", "Laptop"],
    ["Mozilla/5.0 (Linux; Android 11; Smart TV Box) Chrome/120", "TV"],
    ["", "TV"],
  ])("calls %s a %s", (ua, name) => {
    expect(tvName(ua)).toBe(name);
  });
  it("draws the QR code as runs with no edge round it", () => {
    const { size, path } = qrPath("https://example.test/tv/K742A");
    expect(size).toBe(29);
    expect(path.startsWith("M0 0h7v1h-7z")).toBe(true);
    expect(path).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
  });
});
