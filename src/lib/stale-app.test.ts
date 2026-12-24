import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freshStart, isMissingPart } from "./stale-app";

describe("isMissingPart", () => {
  it("knows it in every browser's words", () => {
    for (const message of [
      "Loading chunk 123 failed.",
      "Failed to load chunk /_next/static/chunks/abc.js from module 42",
      "Failed to fetch dynamically imported module: https://x/y.js",
      "Importing a module script failed.",
      "Loading CSS chunk 7 failed.",
    ]) {
      expect(isMissingPart(new Error(message))).toBe(true);
    }
    expect(isMissingPart({ name: "ChunkLoadError", message: "" })).toBe(true);
  });
  it("leaves real faults alone", () => {
    expect(isMissingPart(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isMissingPart(null)).toBe(false);
  });
});

describe("freshStart", () => {
  const reload = vi.fn();
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    reload.mockReset();
    vi.stubGlobal("window", { location: { reload } });
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reloads once, then not again until it's asked to", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: true }));
    expect(await freshStart()).toBe("reloading");
    expect(await freshStart()).toBe("just-did");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(await freshStart(true)).toBe("reloading");
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it("stays put without signal", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await freshStart()).toBe("no-signal");
    expect(await freshStart(true)).toBe("no-signal");
    expect(reload).not.toHaveBeenCalled();
  });
});
