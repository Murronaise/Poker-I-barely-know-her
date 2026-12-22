import { expect, it } from "vitest";
import { newestFirst } from "./live-game-store";

it("puts the latest news first, whichever way round the log was saved", () => {
  const log = [{ id: 2 }, { id: 1 }, { id: 0 }];
  expect(newestFirst(log).map((e) => e.id)).toEqual([2, 1, 0]);
  expect(newestFirst([...log].reverse()).map((e) => e.id)).toEqual([2, 1, 0]);
  expect(log.map((e) => e.id)).toEqual([2, 1, 0]);
});
