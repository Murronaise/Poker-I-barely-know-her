import { expect, it } from "vitest";
import type { HistoricalGame } from "@/lib/historical-games";
import type { Night } from "@/components/vault/NightBoxes";
import { findNights, yearsOf } from "./find-nights";

const game = (id: string, date: string, location: string, names: string[], guest?: string): Night => ({
  game: {
    id, date, location, duration: "", blinds: "", totalPot: 0,
    players: names.map((name) => ({ name, buyIn: 20, cashOut: 20, food: 0 })),
    ...(guest ? { guests: [{ name: guest, buyIn: 20, cashOut: 20, food: 0 }] } : {}),
  } as HistoricalGame,
});
const points = { night: { id: "p", playedAt: "2026-12-05T20:00:00Z", minutes: 60, location: "The Shed", startingChips: 1000, players: [{ name: "Ada", stacks: 1, chips: 1000 }] } } as Night;
const nights = [points, game("b", "4 Dec 2026", "Number 9", ["Ada", "Bo"], "Zed"), game("a", "31 Dec 2020", "Number 9", ["Cy"])];
const found = (words: string, due?: Set<string>) => findNights(nights, words, due).map((n) => ("game" in n ? n.game.id : n.night.id));

it("finds nights by name, guest, place, date and weekday, money and points alike", () => {
  expect(found("")).toEqual(["p", "b", "a"]);
  expect(found("ADA ")).toEqual(["p", "b"]);
  expect(found("zed")).toEqual(["b"]);
  expect(found("number")).toEqual(["b", "a"]);
  expect(found("shed")).toEqual(["p"]);
  expect(found("dec 2020")).toEqual(["a"]);
  expect(found("fri 4")).toEqual(["b"]);
  expect(found("", new Set(["a"]))).toEqual(["a"]);
  expect(found("bo", new Set(["a"]))).toEqual([]);
});

it("lists only the years that have a night, newest first", () => {
  expect(yearsOf(nights)).toEqual(["2026", "2020"]);
  expect(yearsOf([])).toEqual([]);
});
