// The TV's page is plain old script in public/tv-art, which nothing else checks.
// A TV's browser can be ten years old, and one new word in there is a blank TV.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { runInThisContext } from "node:vm";
import { parse, tokenizer } from "acorn";
import { describe, expect, it } from "vitest";
import { BACKS, FELTS, NIGHTS } from "./table-looks";
import { tvPage } from "./tv-page";
import type { TvAnswer, TvCode, TvGame, TvPlayer, TvWinner } from "./tv-types";

const folder = path.join(process.cwd(), "public", "tv-art");
const read = (name: string) => readFileSync(path.join(folder, name), "utf8");
const scripts = readdirSync(folder).filter((name) => name.endsWith(".js"));
/** Everything in quotes in a script, which is where its styles are. */
const quoted = (code: string) => [...tokenizer(code, { ecmaVersion: 5 })].flatMap((t) => (t.type.label === "string" && "value" in t ? [String(t.value)] : []));
const styles = [...scripts.map((name) => [name, quoted(read(name)).join("\n")]), ["the page", tvPage("1")]];

describe("an old TV can run it", () => {
  it.each(scripts)("%s is old-style script", (name) => {
    expect(() => parse(read(name), { ecmaVersion: 5 })).not.toThrow();
  });

  it.each(scripts)("%s asks for nothing the oldest TVs haven't got", (name) => {
    const tooNew =
      /\bfetch\(|\bPromise\b|\bSymbol\b|\bnew (Map|Set|WeakMap|Proxy|URL|AbortController|IntersectionObserver|ResizeObserver)\b|\bObject\.(assign|entries|values|fromEntries)\b|\bArray\.(from|of)\b|\bNumber\.is|\bMath\.(sign|trunc|hypot)\b|\.(includes|find|findIndex|startsWith|endsWith|padStart|padEnd|repeat|flat|flatMap|at|replaceAll|append|prepend|remove|closest|matches|replaceWith|toggleAttribute|animate|finally)\(/g;
    // draw.js has a function of its own called at().
    expect(read(name).match(tooNew) ?? []).toEqual([]);
  });

  it.each(styles)("%s has no styles the oldest TVs would drop", (_name, css) => {
    const banned = /@layer|var\(|(^|[;{"\s])--[a-z]|\bgrid\b|(^|[;{"\s-])gap:|\b(min|max|clamp)\(|\binset:|aspect-ratio|\bblur\(|backdrop|\bfilter:|\bplace-|:is\(|:where\(|\bdvh\b/g;
    expect(css.match(banned) ?? []).toEqual([]);
  });

  it.each(styles)("%s says it the old way too", (_name, css) => {
    const times = (what: RegExp) => (css.match(what) ?? []).length;
    for (const style of ["transform:", "transform-origin:", "transition:", "animation:", "linear-gradient(", "radial-gradient("]) {
      const words = style.replace("(", "\\(");
      expect([style, times(new RegExp(`(?<!-)${words}`, "g"))]).toEqual([style, times(new RegExp(`-webkit-${words}`, "g"))]);
    }
  });
});

describe("the artwork", () => {
  it("is all there, with no spare files", () => {
    const cloths = [...Object.keys(FELTS), ...Object.keys(NIGHTS)];
    // Not the ones from public/vault, which the rest of the site uses too. Those are checked below.
    const named = scripts.flatMap((name) => read(name).match(/(?<=")[a-z0-9-]+\.(?:webp|jpg|png|svg|mp4|webm)(?=")/g) ?? []);
    const wanted = [
      ...cloths.map((cloth) => `table-${cloth}.webp`),
      ...[..."0123456789"].flatMap((n) => [0, 1, 2, 3].flatMap((place) => [`tube${n}-${place}.webp`, `tube${n}-held-${place}.webp`])),
      ...[...Object.keys(BACKS), ...Object.keys(NIGHTS)].map((back) => `back-${back}.svg`),
      ...(read("draw.js").match(/saira-[\w-]+/g) ?? []).map((font) => `${font}.woff`),
      ...named,
      ...scripts,
      "LICENSE-saira.txt",
    ];
    expect(readdirSync(folder).sort()).toEqual([...new Set(wanted)].sort());
  });

  it("has a colour of light for every cloth", () => {
    const light = /var LIGHT = \{([^}]*)\}/.exec(read("draw.js"))?.[1] ?? "";
    // Christmas has fairy lights instead.
    for (const cloth of [...Object.keys(FELTS), ...Object.keys(NIGHTS)]) if (cloth !== "christmas") expect(light).toContain(`${cloth}: "`);
  });

  it("borrows only pictures the site has", () => {
    const borrowed = scripts.flatMap((name) => [...read(name).matchAll(/vault\("([^"]+)"\)/g)].map((m) => m[1]));
    expect(borrowed.length).toBeGreaterThan(0);
    for (const file of borrowed) expect([file, existsSync(path.join(process.cwd(), "public", "vault", file))]).toEqual([file, true]);
  });

  it("only names pages and files that exist", () => {
    for (const [, file] of tvPage("1").matchAll(/(?:src|href)="\/([^"?]+)/g)) expect([file, existsSync(path.join(process.cwd(), "public", file))]).toEqual([file, true]);
  });
});

// ---- What's changed ----

type Moment = { play: string; who?: TvPlayer; left?: number; game?: TvGame; winner?: TvWinner };
type Memory = { now: TvAnswer | null };
type Changes = {
  start(): Memory;
  watch(memory: Memory, answer: unknown, now: number, gap?: number): Moment[];
  holds(moment: Moment, show: unknown): boolean;
};
const page: { PokerTVChanges?: Changes } = {};
runInThisContext(`(function (window) {${read("changes.js")}\n})`)(page);
const changes = page.PokerTVChanges!;

type Is = TvPlayer["is"] | `left ${string}`;
const LOOK = { cloth: "green", cards: "neon" } as const;
/** A game with Ann, Bob, Cat and Dev, unless it says otherwise. */
const game = (who: Record<string, Is> = {}, over: Omit<Partial<TvGame>, "clock"> & { clock?: Partial<TvGame["clock"]> } = {}): TvGame => ({
  show: "game",
  id: "g1",
  look: LOOK,
  counting: false,
  level: 3,
  bigBlind: 60,
  blinds: ["30p", "60p"],
  next: "50p / £1",
  lasts: "20 minutes",
  pot: "£100",
  potIs: "in the pot",
  ...over,
  clock: { left: 600_000, of: 1_200_000, running: true, break: false, ...over.clock },
  players: Object.entries({ Ann: "in", Bob: "in", Cat: "in", Dev: "in", ...who } as Record<string, Is>).map(([name, how]) => {
    const [is, took] = how.split(" ") as [TvPlayer["is"], string?];
    return { name, photo: null, money: "£25", is, ...(took ? { took } : {}) };
  }),
});
const winner = (over: Partial<TvWinner> = {}): TvWinner => ({
  show: "winner",
  id: "g1",
  look: LOOK,
  winners: [{ name: "Ann", photo: null }],
  title: "Ann won the night",
  money: "+£75",
  others: [],
  ...over,
});
const friday = { show: "next", look: LOOK, label: "Next game", word: "Friday", line: "8pm", people: [], tonight: false };
const code: Partial<TvCode> = { show: "code", cards: ["K", "7", "4", "2", "A"], left: 600_000, look: LOOK };

/** A TV that hears an answer every 2 seconds, and says what it would play. */
function tv(...before: unknown[]) {
  const memory = changes.start();
  let now = 1_000_000;
  const hears = (answer: unknown, after = 2000, gap?: number) => {
    now += after;
    return changes.watch(memory, answer, now, gap);
  };
  const says = (answer: unknown, after?: number, gap?: number) => hears(answer, after, gap).map((m) => (m.who ? `${m.play} ${m.who.name}` : m.play));
  for (const answer of before) says(answer);
  return { hears, says, shown: () => memory.now as TvGame, are: () => (memory.now as TvGame).players.map((p) => p.is).join(" ") };
}

describe("someone's out", () => {
  it("plays nothing the first time it looks", () => {
    const set = tv();
    expect(set.says(game({ Ann: "out" }))).toEqual([]);
    expect(set.are()).toBe("out in in in");
  });
  it("waits for a second answer to say so", () => {
    const set = tv(game());
    expect(set.says(game({ Ann: "out" }))).toEqual([]);
    expect(set.are()).toBe("in in in in");
    const [moment] = set.hears(game({ Ann: "out" }));
    expect(moment).toMatchObject({ play: "out", who: { name: "Ann" }, left: 3 });
    expect(set.are()).toBe("out in in in");
    expect(set.says(game({ Ann: "out" }))).toEqual([]);
  });
  it("says nothing if they're straight back in", () => {
    const set = tv(game(), game({ Ann: "out" }));
    expect(set.says(game())).toEqual([]);
    expect(set.says(game())).toEqual([]);
  });
  it("takes two at once one after the other", () => {
    const set = tv(game(), game({ Ann: "out", Cat: "out" }));
    expect(set.hears(game({ Ann: "out", Cat: "out" })).map((m) => [m.who?.name, m.left])).toEqual([["Ann", 3], ["Cat", 2]]);
  });
  it("lets them buy back in without a fuss, and go out again", () => {
    const set = tv(game({ Ann: "out" }));
    expect(set.says(game())).toEqual([]);
    expect(set.are()).toBe("in in in in");
    set.says(game({ Ann: "out" }));
    expect(set.says(game({ Ann: "out" }))).toEqual(["out Ann"]);
  });
  it("tells two people with the same name apart", () => {
    const both = (first: TvPlayer["is"], second: TvPlayer["is"]) => ({ ...game(), players: [first, second, "in" as const].map((is, i) => ({ name: i < 2 ? "Sam" : "Bob", photo: null, money: "£25", is })) });
    const set = tv(both("in", "in"), both("in", "out"));
    expect(set.says(both("in", "out"))).toEqual(["out Sam"]);
    expect(set.are()).toBe("in out in");
  });
});

describe("someone cashes out early", () => {
  it("waits 6 seconds for the amount to stop changing", () => {
    const set = tv(game());
    expect(set.says(game({ Bob: "left £8" }))).toEqual([]);
    expect(set.says(game({ Bob: "left £80" }))).toEqual([]);
    expect(set.says(game({ Bob: "left £80" }))).toEqual([]);
    expect(set.are()).toBe("in in in in");
    expect(set.says(game({ Bob: "left £80" }))).toEqual([]);
    const [moment] = set.hears(game({ Bob: "left £80" }));
    expect(moment).toMatchObject({ play: "left", who: { name: "Bob", took: "£80" }, left: 3 });
  });
  it("just shows it if the amount's put right later", () => {
    const set = tv(game(), ...Array(4).fill(game({ Bob: "left £80" })));
    expect(set.says(game({ Bob: "left £85" }))).toEqual([]);
    expect(set.shown().players[1].took).toBe("£85");
  });
});

describe("the blinds", () => {
  const next = { level: 4, bigBlind: 100 };
  it("go up", () => expect(tv(game()).says(game({}, next))).toEqual(["up"]));
  it("go up once, however many levels it's behind", () => expect(tv(game()).says(game({}, { level: 7, bigBlind: 400 }))).toEqual(["up"]));
  it("aren't news when the host puts them right", () => {
    expect(tv(game()).says(game({}, { level: 4, bigBlind: 40 }))).toEqual([]);
    expect(tv(game()).says(game({}, { level: 4 }))).toEqual([]);
    expect(tv(game()).says(game({}, { bigBlind: 100 }))).toEqual([]);
  });
  it("go up when a break's over, not when it starts", () => {
    const set = tv(game());
    // During a break they're already the ones it'll come back to.
    expect(set.says(game({}, { bigBlind: 100, clock: { break: true } }))).toEqual([]);
    expect(set.says(game({}, next))).toEqual(["up"]);
  });
});

describe("the end of a game", () => {
  it("keeps everyone where they were while the chips are being counted", () => {
    const set = tv(game({ Dev: "out" }), game({ Dev: "out" }, { counting: true }));
    expect(set.says(game({ Ann: "left £80", Bob: "out", Dev: "out" }, { counting: true }))).toEqual([]);
    expect(set.says(game({ Ann: "left £80", Bob: "out", Dev: "out" }, { counting: true }))).toEqual([]);
    expect(set.are()).toBe("in in in out");
    expect(set.shown().players[0].took).toBeUndefined();
    expect(set.says(winner())).toEqual(["winner"]);
  });
  it("goes quietly back to the clock if they play on", () => {
    const set = tv(game(), game({ Ann: "out" }, { counting: true, level: 4, bigBlind: 100 }));
    expect(set.says(game({ Ann: "out" }, { level: 4, bigBlind: 100 }))).toEqual([]);
    expect(set.are()).toBe("out in in in");
    expect(set.shown().counting).toBe(false);
  });
  it("takes everyone going at once for the end, whatever the server says", () => {
    const set = tv(game());
    expect(set.says(game({ Ann: "left £100", Bob: "out", Cat: "out", Dev: "out" }))).toEqual([]);
    expect(set.shown().counting).toBe(true);
    expect(set.are()).toBe("in in in in");
    const most = tv(game());
    expect(most.says(game({ Bob: "out", Cat: "out", Dev: "out" }))).toEqual([]);
    expect(most.are()).toBe("in in in in");
    const lastTwo = tv(game({ Cat: "out", Dev: "out" }));
    for (let i = 0; i < 5; i++) expect(lastTwo.says(game({ Ann: "left £100", Bob: "out", Cat: "out", Dev: "out" }))).toEqual([]);
    expect(lastTwo.are()).toBe("in in out out");
  });
  it("doesn't take the last one going out for the end", () => {
    const set = tv(game({ Cat: "out", Dev: "out" }), game({ Bob: "out", Cat: "out", Dev: "out" }));
    expect(set.hears(game({ Bob: "out", Cat: "out", Dev: "out" }))).toMatchObject([{ play: "out", who: { name: "Bob" }, left: 1 }]);
  });
  it("plays the winner once, on the cloth they played on, with their gold edge", () => {
    const set = tv({ ...game({}, { look: { cloth: "birthday", cards: "birthday" } }), players: [{ name: "Ann", photo: null, money: "£25", is: "in", star: true }] });
    const [moment] = set.hears(winner());
    expect(moment).toMatchObject({ play: "winner", winner: { look: { cloth: "birthday" }, winners: [{ name: "Ann", star: true }] } });
    expect(set.says(winner())).toEqual([]);
    expect(set.says(game({}, { id: "g2" }))).toEqual(["deal"]);
    // That one was scrapped.
    expect(set.says(winner())).toEqual([]);
  });
});

describe("starting and stopping", () => {
  it("shuffles up for a new game, but not one that's under way", () => {
    expect(tv(friday).says(game())).toEqual(["deal"]);
    expect(tv(winner({ id: "g0" })).says(game())).toEqual(["deal"]);
    expect(tv(friday).says(game({ Ann: "out" }))).toEqual([]);
  });
  it("welcomes a TV that's just been connected, whatever's on", () => {
    for (const answer of [friday, game(), winner()]) expect(tv(code).says(answer)).toEqual(["connected"]);
    expect(tv(code).says({ ...code, cards: ["9", "9", "2", "A", "J"] })).toEqual([]);
  });
  it("just shows how things are after half a minute without an answer", () => {
    const set = tv(game());
    expect(set.says(game({ Ann: "out" }, { level: 4, bigBlind: 100 }), 31_000)).toEqual([]);
    expect(set.are()).toBe("out in in in");
    expect(tv(game()).says(winner(), 31_000)).toEqual([]);
    // When it only asks once a minute, a minute isn't a long time.
    expect(tv(friday).says(game(), 61_000, 90_000)).toEqual(["deal"]);
  });
  it("isn't thrown by a TV putting its own clock back", () => {
    const set = tv(game(), game({ Ann: "out" }));
    expect(set.says(game({ Ann: "out" }), -3_600_000)).toEqual([]);
    expect(set.are()).toBe("out in in in");
  });
});

describe("a moment that's had to wait", () => {
  const [out] = tv(game(), game({ Ann: "out" })).hears(game({ Ann: "out" }));
  const [up] = tv(game()).hears(game({}, { level: 4, bigBlind: 100 }));
  it("plays if it's still true", () => {
    expect(changes.holds(out, game({ Ann: "out", Bob: "out" }))).toBe(true);
    expect(changes.holds(up, game({}, { level: 4, bigBlind: 100 }))).toBe(true);
  });
  it("is dropped if it isn't", () => {
    expect(changes.holds(out, game())).toBe(false);
    expect(changes.holds(out, game({ Ann: "out" }, { counting: true }))).toBe(false);
    expect(changes.holds(out, winner())).toBe(false);
    expect(changes.holds(up, game({}, { level: 5, bigBlind: 200 }))).toBe(false);
  });
});
