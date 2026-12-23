import { expect, it } from "vitest";
import { migrateLiveGameSnapshot, newestFirst, type LiveGameSnapshot } from "./live-game-store";

it("puts the latest news first, whichever way round the log was saved", () => {
  const log = [{ id: 2 }, { id: 1 }, { id: 0 }];
  expect(newestFirst(log).map((e) => e.id)).toEqual([2, 1, 0]);
  expect(newestFirst([...log].reverse()).map((e) => e.id)).toEqual([2, 1, 0]);
  expect(log.map((e) => e.id)).toEqual([2, 1, 0]);
});

it("keeps the table's look, tidied, and leaves it out of a game saved before there was one", () => {
  const saved = { v: 3, players: [], events: [] } as unknown as LiveGameSnapshot;
  const look = { felt: "black", back: "gold", night: "birthday", star: "Sam" } as const;
  expect(migrateLiveGameSnapshot({ ...saved, look }).look).toEqual(look);
  expect(migrateLiveGameSnapshot({ ...saved, look: { ...look, felt: "tartan" } as never }).look).toEqual({ ...look, felt: "green" });
  expect(migrateLiveGameSnapshot(saved)).not.toHaveProperty("look");
  expect(migrateLiveGameSnapshot({ ...saved, look: "blue" as never })).not.toHaveProperty("look");
});
