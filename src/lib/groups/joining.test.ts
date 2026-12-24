import { describe, expect, it } from "vitest";
import { checkStart, showCode, tidyCode, whyNot } from "./joining";
import { newJoinCode } from "./joining-db";

describe("a joining code", () => {
  it("is read however it's typed or pasted", () => {
    for (const typed of ["K7QM4XRT", "k7qm 4xrt", " K7QM-4XRT ", "https://site.example/join/K7QM4XRT", "Come and play! https://site.example/join/k7qm4xrt?x=1 see you"]) expect(tidyCode(typed), typed).toBe("K7QM4XRT");
    for (const typed of ["", null, undefined, "K7QM4XR", "K7QM4XRTT", "K7QM4XR0", "IOU12345", "https://site.example/in/K7QM4XRT"]) expect(tidyCode(typed), String(typed)).toBeNull();
    expect(showCode("K7QM4XRT")).toBe("K7QM 4XRT");
  });

  it("made here is one the database takes", () => {
    const made = Array.from({ length: 200 }, newJoinCode);
    for (const code of made) expect(tidyCode(code)).toBe(code);
    expect(new Set(made).size).toBe(200);
  });
});

describe("starting a group", () => {
  const good = { name: "  Hilltop   Poker ", colour: "purple", emblem: "crown", venue: "The flat", days: [5], currency: "EUR", buyIn: 20, host: "Marcus", players: ["Dana", "dana", " Tom ", "marcus"], code: "k7qm 4xrt" };

  it("tidies it up, and never counts a name twice", () => {
    expect(checkStart({ ...good, banker: "someone", open: true })).toEqual({
      start: { name: "Hilltop Poker", look: { colour: "purple", emblem: "crown" }, settings: { venue: "The flat", days: [5], currency: "EUR", buyIn: 20, weeks: "every" }, host: "Marcus", players: ["Dana", "Tom"], code: "K7QM4XRT" },
    });
  });

  it("says what's wrong", () => {
    for (const bad of [null, {}, { ...good, name: " " }, { ...good, colour: "gold" }, { ...good, emblem: "ace" }, { ...good, host: "x" }, { ...good, players: ["<b>"] }, { ...good, buyIn: 0 }, { ...good, days: [] }, { ...good, players: Array.from({ length: 41 }, (_, i) => `Player ${i}`) }]) {
      expect(checkStart(bad).wrong, JSON.stringify(bad)?.slice(0, 80)).toBeTruthy();
    }
  });

  it("anything unexpected from the database is a plain failure", () => {
    expect(whyNot("nonsense")[0]).toBe(500);
    expect(whyNot("taken")[0]).toBe(409);
  });
});
