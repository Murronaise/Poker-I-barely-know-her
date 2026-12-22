import { describe, expect, it } from "vitest";
import type { RsvpResponse } from "@/lib/polls";
import { makeAnswerQueue, unsavedTaps, type AnswerJob, type SaveResult } from "./answer-queue";
import { slot, type AnswerPerson } from "./answers";

const ben: AnswerPerson = { name: "Ben", photo: null, userId: null, onApp: false, invited: false, regular: true };
const job = (response: RsvpResponse | null, optionId = "fri"): AnswerJob => ({
  person: ben, changes: [{ optionId, seen: null, response }], addedBy: "toby", message: String(response),
});
const saved: SaveResult = { ok: true, userId: "b", playerName: "Ben", rsvps: [] };

/** A queue whose saves finish when told to. */
function setup() {
  const waiting: { job: AnswerJob; finish: (r: SaveResult) => void }[] = [];
  const seen: string[] = [];
  let left: readonly AnswerJob[] = [];
  const queue = makeAnswerQueue({
    save: (j) => new Promise((finish) => waiting.push({ job: j, finish })),
    change: (jobs) => (left = jobs),
    saved: (j) => void seen.push(`saved ${j.message}`),
    failed: async (error) => void seen.push(error),
  });
  const finish = async (r: SaveResult) => {
    waiting.shift()!.finish(r);
    await new Promise((ok) => setTimeout(ok));
  };
  return { queue, waiting, seen, finish, left: () => left.map((j) => j.message) };
}

describe("saving a host's taps", () => {
  it("saves one at a time, in the order they were tapped", async () => {
    const { queue, waiting, seen, finish, left } = setup();
    queue.add(job("yes"));
    queue.add(job("no"));
    queue.add(job("maybe", "sat"));
    expect(waiting.map((w) => w.job.message)).toEqual(["yes"]);
    await finish(saved);
    expect(waiting.map((w) => w.job.message)).toEqual(["no"]);
    expect(left()).toEqual(["no", "maybe"]);
    await finish(saved);
    await finish(saved);
    expect(seen).toEqual(["saved yes", "saved no", "saved maybe"]);
    expect(left()).toEqual([]);
  });
  it("puts everything back if one can't be saved, then carries on working", async () => {
    const { queue, waiting, seen, finish, left } = setup();
    queue.add(job("yes"));
    queue.add(job("no"));
    await finish({ ok: false, error: "no signal" });
    expect(seen).toEqual(["no signal"]);
    expect(left()).toEqual([]);
    expect(waiting).toEqual([]);
    queue.add(job("maybe"));
    await finish(saved);
    expect(seen).toEqual(["no signal", "saved maybe"]);
  });
});

it("shows the latest tap for each night", () => {
  const taps = unsavedTaps([job("yes"), job("no"), job(null, "sat")]);
  expect(taps.get(slot("fri", ben))).toEqual({ response: "no", addedBy: "toby" });
  expect(taps.get(slot("sat", ben))).toBeNull();
  expect(taps.has(slot("sun", ben))).toBe(false);
  // An Undo says whose answer it was.
  const undo: AnswerJob = { ...job("yes"), changes: [{ optionId: "fri", seen: null, response: "yes", addedBy: null }] };
  expect(unsavedTaps([undo]).get(slot("fri", ben))).toEqual({ response: "yes", addedBy: null });
});
