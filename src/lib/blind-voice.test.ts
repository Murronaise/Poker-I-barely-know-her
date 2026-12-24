import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { spokenAmount, spokenLevel } from "./blind-voice";
import { stepLabel } from "./blind-schedule";

describe("what the voice says", () => {
  it.each([["10p", "10 pence"], ["£1", "1 pound"], ["£2.00", "2 pounds"], ["£1.20", "1 pound 20"], ["£0.50", "50 pence"], ["1,000", "1000"], ["25", "25"]])("%s", (from, to) => {
    expect(spokenAmount(from)).toBe(to);
  });
  it("reads the labels the table really writes", () => {
    const p = (n: number) => (n < 1 ? `${Math.round(n * 100)}p` : `£${n}`);
    expect(spokenLevel(stepLabel({ level: { sb: 0.5, bb: 1, minutes: 20 }, blindLevel: 5, startedAt: 0 } as never, p))).toBe("Blinds are up. 50 pence, 1 pound.");
    expect(spokenLevel(stepLabel({ level: { sb: 0, bb: 0, minutes: 10, isBreak: true }, blindLevel: 5, startedAt: 0 } as never, p))).toBe("Break time. 10 minutes.");
    expect(spokenLevel("Kai is out")).toBeNull();
  });
});

describe("say", () => {
  const said: string[] = [];
  let saved = "{}";
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    said.length = 0;
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    vi.stubGlobal("window", { SpeechSynthesisUtterance: 1, localStorage: { getItem: () => saved, setItem: () => {} }, speechSynthesis: { cancel: () => {}, speak: (l: { text: string }) => said.push(l.text) } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const run = async (settings: string, ...lines: string[]) => {
    saved = settings;
    const { say } = await import("./blind-voice");
    lines.forEach((l) => say(l));
    vi.runAllTimers();
    return said;
  };
  it("stays quiet until it's switched on", async () => expect(await run("{}", "hello")).toEqual([]));
  it("stays quiet when the sound's off", async () => expect(await run('{"voice":true,"muted":true}', "hello")).toEqual([]));
  it("says only the newest", async () => expect(await run('{"voice":true}', "old", "new")).toEqual(["new"]));
});
