import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isFestive, isLiveTablePath, shouldSnow } from "./festive";

describe("isFestive", () => {
  it.each([
    ["2026-11-30T23:59:59Z", false],
    ["2026-12-01T00:00:00Z", true],
    ["2026-12-25T12:00:00Z", true],
    ["2026-12-31T23:59:59Z", true],
    ["2027-01-01T23:59:59Z", true],
    ["2027-01-02T00:00:00Z", false],
    ["2027-07-01T12:00:00Z", false],
    ["2027-12-01T00:00:00Z", true],
  ])("%s -> %s", (when, on) => expect(isFestive(new Date(when))).toBe(on));
});

describe("shouldSnow", () => {
  const now = Date.UTC(2026, 11, 22, 20);
  it("snows the first time the app is opened", () => expect(shouldSnow(null, now)).toBe(true));
  it("doesn't snow again a few minutes later", () => expect(shouldSnow(now - 5 * 60_000, now)).toBe(false));
  it("snows again after half an hour", () => expect(shouldSnow(now - 30 * 60_000, now)).toBe(true));
  it("isn't stuck if the phone's clock was put back", () => expect(shouldSnow(now + 60_000, now)).toBe(true));
});

describe("isLiveTablePath", () => {
  it.each(["/games/ci3bnle", "/games/ci3bnle/watch", "/games/ci3bnle/tv", "/games/pollyanna"])("no snow on %s", (p) => expect(isLiveTablePath(p)).toBe(true));
  it.each(["/", "/games", "/games/poll", "/games/poll/new", "/games/create", "/games/history/ci3bnle", "/players"])("snow on %s", (p) => expect(isLiveTablePath(p)).toBe(false));
});

it("has a drawing for every picture the festive look asks for", () => {
  const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
  const css = read("src/components/festive/festive.module.css");
  const asked = [css, read("src/components/festive/Festive.tsx"), read("src/app/games/[id]/_live/DealAnimation.tsx")]
    .flatMap((text) => [...text.matchAll(/\/festive\/([a-z-]+)\.svg/g)].map((m) => m[1]));
  const suits = ["spade", "heart", "club", "diamond"].map((s) => `flake-${s}`);
  const names = new Set([...asked, ...suits]);
  expect(names.size).toBeGreaterThanOrEqual(16);
  for (const name of names) expect(fs.existsSync(path.join(process.cwd(), "public/festive", `${name}.svg`)), name).toBe(true);
});
