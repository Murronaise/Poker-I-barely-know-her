import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  BACKS,
  DEFAULT_LOOK,
  FELTS,
  NIGHTS,
  cardsOf,
  clothOf,
  loadRememberedLook,
  parseTableLook,
  rememberLook,
  seasonOn,
  startingLook,
  withBack,
  withFelt,
  withNight,
  withNightCards,
  withStar,
  type TableLook,
} from "./table-looks";

const everyday: TableLook = { felt: "blue", back: "red" };
const at = (iso: string) => new Date(iso);

describe("picking", () => {
  it("lays the felt and deals the cards that were picked", () => {
    expect([clothOf(everyday), cardsOf(everyday)]).toEqual(["blue", "red"]);
  });

  it("brings a special night's own cloth and cards", () => {
    const look = withNight(everyday, "halloween");
    expect([clothOf(look), cardsOf(look)]).toEqual(["halloween", "halloween"]);
  });

  it("goes back to the everyday choice when the night is tapped again", () => {
    expect(withNight(withNight(everyday, "halloween"), "halloween")).toEqual(everyday);
  });

  it("goes back to everyday cards when a felt is picked on a special night", () => {
    expect(withFelt(withNight(everyday, "christmas"), "pink")).toEqual({ felt: "pink", back: "red" });
  });

  it("mixes any card backs with a special night, and back again", () => {
    const mixed = withBack(withNight(everyday, "christmas"), "gold");
    expect([clothOf(mixed), cardsOf(mixed)]).toEqual(["christmas", "gold"]);
    expect(cardsOf(withNightCards(mixed))).toBe("christmas");
  });

  it("starts a different night with its own cards and nobody's birthday", () => {
    const party = withStar(withBack(withNight(everyday, "birthday"), "gold"), "Sam");
    expect(withNight(party, "halloween")).toEqual({ felt: "blue", back: "gold", night: "halloween" });
  });

  it("picks whose birthday it is, and unpicks them", () => {
    const party = withNight(everyday, "birthday");
    expect(withStar(party, "Sam").star).toBe("Sam");
    expect(withStar(withStar(party, "Sam"), "Jo").star).toBe("Jo");
    expect(withStar(withStar(party, "Sam"), "Sam")).toEqual(party);
  });
});

describe("parseTableLook", () => {
  it("keeps a whole look", () => {
    const look: TableLook = { felt: "black", back: "gold", night: "birthday", plainCards: true, star: "Sam" };
    expect(parseTableLook(JSON.parse(JSON.stringify(look)))).toEqual(look);
  });

  it.each([null, undefined, "blue", 7, [], true])("has nothing to say about %j", (value) => expect(parseTableLook(value)).toBeNull());

  it("falls back to green and neon for names it doesn't know", () => {
    expect(parseTableLook({ felt: "tartan", back: "toString", night: "easter" })).toEqual(DEFAULT_LOOK);
  });

  it("drops what only makes sense on a special night", () => {
    expect(parseTableLook({ ...everyday, plainCards: true, star: "Sam" })).toEqual(everyday);
    expect(parseTableLook({ ...everyday, night: "halloween", star: "Sam" })).toEqual({ ...everyday, night: "halloween" });
    expect(parseTableLook({ ...everyday, night: "birthday", star: "x".repeat(61) })).toEqual({ ...everyday, night: "birthday" });
  });
});

describe("seasonOn", () => {
  it.each([
    ["2026-10-24T20:00:00Z", undefined],
    ["2026-10-25T18:00:00Z", "halloween"],
    ["2026-10-31T23:30:00Z", "halloween"],
    ["2026-11-01T00:30:00Z", undefined],
    ["2026-11-30T20:00:00Z", undefined],
    ["2026-12-01T00:00:00Z", "christmas"],
    ["2027-01-01T23:00:00Z", "christmas"],
    ["2027-01-02T00:00:00Z", undefined],
  ])("%s -> %s", (when, night) => expect(seasonOn(at(when))?.night).toBe(night));

  it("counts New Year's Day in with the December before", () => {
    expect(seasonOn(at("2027-01-01T12:00:00Z"))?.since).toBe(Date.UTC(2026, 11, 1));
  });
});

describe("startingLook", () => {
  const summer = at("2026-07-10T19:00:00Z");
  const xmas = at("2026-12-23T19:00:00Z");
  const picked = (look: TableLook, when: string) => ({ look, at: Date.parse(when) });

  it("is green with neon cards to begin with", () => expect(startingLook(summer, null)).toEqual(DEFAULT_LOOK));
  it("is the last look used", () => expect(startingLook(summer, picked(everyday, "2026-06-01"))).toEqual(everyday));

  it("adds Christmas in December and keeps the everyday choice for afterwards", () => {
    expect(startingLook(xmas, picked(everyday, "2026-11-01"))).toEqual({ ...everyday, night: "christmas" });
    expect(startingLook(at("2027-01-05"), picked(everyday, "2026-11-01"))).toEqual(everyday);
  });

  it("leaves Christmas off once the host has turned it off, until next year", () => {
    const off = picked(everyday, "2026-12-04T21:00:00Z");
    expect(startingLook(xmas, off)).toEqual(everyday);
    expect(startingLook(at("2027-01-01T19:00:00Z"), off)).toEqual(everyday);
    expect(startingLook(at("2027-12-04T19:00:00Z"), off)).toEqual({ ...everyday, night: "christmas" });
  });

  it("remembers different cards on a Christmas table", () => {
    const mixed: TableLook = { ...everyday, night: "christmas", plainCards: true };
    expect(startingLook(xmas, picked(mixed, "2026-12-04"))).toEqual(mixed);
    expect(startingLook(at("2027-12-04"), picked(mixed, "2026-12-04"))).toEqual({ ...everyday, night: "christmas" });
  });

  it("never carries a birthday over", () => {
    const party: TableLook = { ...everyday, night: "birthday", star: "Sam" };
    expect(startingLook(summer, picked(party, "2026-07-03"))).toEqual(everyday);
    expect(startingLook(xmas, picked(party, "2026-12-11"))).toEqual({ ...everyday, night: "christmas" });
  });

  it("doesn't bring back Halloween in November", () => {
    expect(startingLook(at("2026-11-06"), picked({ ...everyday, night: "halloween" }, "2026-10-30"))).toEqual(everyday);
  });
});

describe("remembering on this phone", () => {
  afterEach(() => vi.unstubAllGlobals());
  const phone = (start: Record<string, string> = {}) => {
    const kept = { ...start };
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) });
    return kept;
  };

  it("gives back what was picked, and when", () => {
    phone();
    rememberLook(everyday, 1234);
    expect(loadRememberedLook()).toEqual({ look: everyday, at: 1234 });
  });

  it("has nothing on a new phone, or in private browsing, or when it's garbled", () => {
    phone();
    expect(loadRememberedLook()).toBeNull();
    phone({ "poker-tracker:table-look": "{oops" });
    expect(loadRememberedLook()).toBeNull();
    vi.stubGlobal("localStorage", undefined);
    expect(loadRememberedLook()).toBeNull();
    expect(() => rememberLook(everyday)).not.toThrow();
  });
});

describe("the artwork and colours", () => {
  const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
  const css = read("src/app/table-looks.css");

  it("has colours for every felt and special night", () => {
    // Green is the starting point the others change.
    for (const look of [...Object.keys(FELTS), ...Object.keys(NIGHTS)].filter((l) => l !== "green")) expect(css, look).toContain(`[data-table-look="${look}"] { --cloth:`);
  });

  it("has a card back for each", () => {
    for (const back of [...Object.keys(BACKS), ...Object.keys(NIGHTS)]) expect(css, back).toContain(`url(/looks/back-${back}.svg)`);
  });

  it("has every picture that's asked for", () => {
    const all = [css, read("src/components/festive/festive.module.css"), read("src/app/games/[id]/_live/table-look.module.css")].join("\n");
    const asked = new Set([...all.matchAll(/url\((\/(?:looks|festive)\/[\w.-]+)\)/g)].map((m) => m[1]));
    expect(asked.size).toBeGreaterThan(24);
    for (const file of asked) expect(fs.existsSync(path.join(process.cwd(), "public", file)), file).toBe(true);
  });
});
