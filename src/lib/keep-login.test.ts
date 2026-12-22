import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetsLogins, keepLoggedIn } from "./keep-login";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

type Session = { access_token: string; expires_at: number };
type Call = { own: boolean; signal: AbortSignal; answer: (ok: boolean) => Promise<void> };

let calls: Call[];
let stored: Map<string, string>;
let tell: (session: Session | null) => void;

function open({ userAgent = IPHONE, homeScreen = false } = {}) {
  vi.stubGlobal("navigator", { userAgent, standalone: homeScreen });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) });
  tell = () => {};
  keepLoggedIn({ auth: { onAuthStateChange: (f: (event: string, s: Session | null) => void) => { tell = (s) => f("TOKEN_REFRESHED", s); } } } as never);
}
const login = (name: string, minutes = 60): Session => ({ access_token: name, expires_at: Math.floor(Date.now() / 1000) + minutes * 60 });

beforeEach(() => {
  calls = [];
  stored = new Map();
  vi.stubGlobal("fetch", (_url: string, init: { body: string; signal: AbortSignal }) =>
    new Promise((done) => {
      calls.push({ ...JSON.parse(init.body), signal: init.signal, answer: async (ok) => { done({ ok }); await new Promise((r) => setTimeout(r)); } });
    }));
});
afterEach(() => vi.unstubAllGlobals());

describe("forgetsLogins", () => {
  it.each([
    [IPHONE, true],
    [IPHONE.replace("Version/18.6", "CriOS/140.0"), true],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15", true],
    [ANDROID, false],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", false],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", false],
  ])("%s", (userAgent, expected) => expect(forgetsLogins(userAgent)).toBe(expected));
});

describe("keepLoggedIn", () => {
  it("does nothing on Android", () => {
    open({ userAgent: ANDROID });
    tell(login("a"));
    expect(calls).toHaveLength(0);
  });

  it("saves each new login once", () => {
    open();
    tell(login("a"));
    tell(login("a"));
    tell(login("b"));
    expect(calls.map((c) => c.own)).toEqual([false, false]);
  });

  it("drops an answer that's been overtaken by a newer login, or by logging out", () => {
    open();
    tell(login("a"));
    tell(login("b"));
    expect(calls.map((c) => c.signal.aborted)).toEqual([true, false]);
    tell(null);
    expect(calls.map((c) => c.signal.aborted)).toEqual([true, true]);
    expect(calls).toHaveLength(2);
  });

  it("leaves a login that's about to be replaced", () => {
    open();
    tell(login("a", 4));
    expect(calls).toHaveLength(0);
    tell(login("b"));
    expect(calls).toHaveLength(1);
  });

  it("gets the home-screen app a login of its own, once it's worked", async () => {
    open({ homeScreen: true });
    tell(login("copied"));
    await calls[0].answer(false);
    tell(login("b"));
    await calls[1].answer(true);
    tell(login("c"));
    expect(calls.map((c) => c.own)).toEqual([true, true, false]);
  });
});
