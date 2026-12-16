import { beforeEach, describe, expect, it } from "vitest";
import {
  finishLockIn,
  noteLocked,
  noteLockedDates,
  noteUnlocked,
  pendingLockIns,
  resetLockInMemory,
} from "./lock-in-memory";

const A = "2026-12-19";
const B = "2027-01-02";

describe("lock-in memory", () => {
  beforeEach(resetLockInMemory);

  it("treats nights already locked on the first read as old news", () => {
    noteLockedDates([A]);
    expect([...pendingLockIns()]).toEqual([]);
  });

  it("flags a night that becomes locked between two reads, once", () => {
    noteLockedDates([]);
    noteLockedDates([A]);
    expect([...pendingLockIns()]).toEqual([A]);
    finishLockIn(A);
    noteLockedDates([A]);
    expect([...pendingLockIns()]).toEqual([]);
  });

  it("keeps a night waiting until its flourish has been shown", () => {
    noteLockedDates([B]);
    noteLockedDates([A, B]);
    noteLockedDates([A, B]);
    expect([...pendingLockIns()]).toEqual([A]);
  });

  it("flags an admin's own confirm", () => {
    noteLockedDates([]);
    noteLocked(A);
    expect([...pendingLockIns()]).toEqual([A]);
  });

  it("flags a night again after it is cancelled and re-locked", () => {
    noteLockedDates([A]);
    noteUnlocked(A);
    noteLockedDates([A]);
    expect([...pendingLockIns()]).toEqual([A]);
  });

  it("drops a waiting flourish if the night is unlocked before it plays", () => {
    noteLockedDates([]);
    noteLockedDates([A]);
    noteLockedDates([]);
    expect([...pendingLockIns()]).toEqual([]);
  });
});
