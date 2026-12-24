import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A pretend browser whose sound starts off, and comes on when `allow` is called. */
function pretendBrowser() {
  const heard: number[] = [];
  const waiting: (() => void)[] = [];
  const audio = {
    state: "suspended",
    currentTime: 0,
    destination: {},
    createGain: () => ({ gain: { value: 1 }, connect: (to: unknown) => to }),
    createBufferSource: () => ({ connect: (to: unknown) => to, start: (at: number) => heard.push(at) }),
    decodeAudioData: (_: unknown, done: (b: object) => void) => done({}),
    resume: () => new Promise<void>((done) => waiting.push(done)),
  };
  const listeners = new Map<string, () => void>();
  const listen = (name: string, fn: () => void) => void listeners.set(name, fn);
  vi.stubGlobal("window", { AudioContext: function () { return audio; }, addEventListener: listen, localStorage: { getItem: () => null } });
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: listen });
  vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  const allow = () => {
    audio.state = "running";
    waiting.splice(0).forEach((done) => done());
  };
  return { audio, heard, waiting, listeners, allow };
}

describe("playSound", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const settle = () => new Promise((done) => setImmediate(done));

  it("plays as soon as the tap that allows sound has let it", async () => {
    const page = pretendBrowser();
    const { playSound } = await import("./sound-pack");
    playSound("level");
    await settle();
    expect(page.heard).toHaveLength(0);
    page.allow();
    await settle();
    expect(page.heard).toHaveLength(1);
  });

  it("drops what was missed while sound was off", async () => {
    const page = pretendBrowser();
    const { playSound } = await import("./sound-pack");
    playSound("level");
    playSound("bust");
    await settle();
    vi.advanceTimersByTime(60_000);
    page.allow();
    await settle();
    expect(page.heard).toHaveLength(0);
    playSound("level");
    await settle();
    expect(page.heard).toHaveLength(1);
  });

  it("starts sound again when an iPhone comes back from a call", async () => {
    const page = pretendBrowser();
    const { playSound } = await import("./sound-pack");
    playSound("level");
    page.allow();
    await settle();
    page.audio.state = "interrupted";
    page.listeners.get("visibilitychange")!();
    expect(page.waiting).toHaveLength(1);
  });
});
