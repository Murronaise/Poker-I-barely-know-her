import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";
import {
  clearSignedOutVote,
  describeSignedOutVote,
  readSignedOutVote,
  saveSignedOutVote,
  SIGNED_OUT_VOTE_MS,
  signedOutVoteFor,
  signedOutVotePath,
} from "./signed-out-vote";

const KEY = "pt:signedOutVote";
const NOW = Date.UTC(2026, 11, 22, 20, 0);
const vote = { optionId: "opt-1", date: "2027-01-08", response: "yes" as const };

function phone(saved?: unknown) {
  const kept = new Map<string, string>();
  if (saved !== undefined) kept.set(KEY, typeof saved === "string" ? saved : JSON.stringify(saved));
  return {
    kept,
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
}

const blocked = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("a vote tapped while signed out", () => {
  it("comes back exactly as it was tapped", () => {
    const p = phone();
    expect(saveSignedOutVote(vote, NOW, p)).toBe(true);
    expect(readSignedOutVote(NOW + 5 * 60_000, p)).toEqual({ ...vote, at: NOW });
  });

  it("is forgotten after an hour, and cleared off the phone", () => {
    const p = phone();
    saveSignedOutVote(vote, NOW, p);
    expect(readSignedOutVote(NOW + SIGNED_OUT_VOTE_MS - 1, p)).not.toBeNull();
    expect(readSignedOutVote(NOW + SIGNED_OUT_VOTE_MS, p)).toBeNull();
    expect(p.kept.size).toBe(0);
  });

  it("can be cleared, so it's only ever cast once", () => {
    const p = phone();
    saveSignedOutVote(vote, NOW, p);
    clearSignedOutVote(p);
    expect(readSignedOutVote(NOW, p)).toBeNull();
  });

  it.each([
    ["cut-short text", '{"optionId":"opt-1","da'],
    ["nothing useful", null],
    ["an answer that doesn't exist", { ...vote, response: "toString", at: NOW }],
    ["a date that doesn't exist", { ...vote, date: "2027-02-31", at: NOW }],
    ["a date with extras", { ...vote, date: "2027-01-08&vote=yes", at: NOW }],
    ["no night", { ...vote, optionId: "", at: NOW }],
    ["no time", vote],
  ])("throws away %s", (_name, saved) => {
    const p = phone(saved);
    expect(readSignedOutVote(NOW, p)).toBeNull();
    expect(p.kept.size).toBe(0);
  });

  it("copes when the browser blocks storage", () => {
    expect(saveSignedOutVote(vote, NOW, blocked)).toBe(false);
    expect(readSignedOutVote(NOW, blocked)).toBeNull();
    expect(() => clearSignedOutVote(blocked)).not.toThrow();
    expect(saveSignedOutVote(vote, NOW, null)).toBe(false);
  });
});

describe("the link back after logging in", () => {
  it("carries the date but never the answer, and passes the redirect check", () => {
    const path = signedOutVotePath(vote);
    expect(path).toBe("/games/poll?date=2027-01-08");
    expect(path).not.toMatch(/yes/i);
    expect(safeNext(path)).toBe(path);
  });

  it("only claims a log-in that was for this vote", () => {
    const p = phone({ ...vote, at: NOW });
    expect(signedOutVoteFor("/games/poll?date=2027-01-08", NOW, p)?.optionId).toBe("opt-1");
    expect(signedOutVoteFor("/games/poll?date=2027-01-15", NOW, p)).toBeNull();
    expect(signedOutVoteFor("/account", NOW, p)).toBeNull();
    // No destination at all: they came from a confirmation email.
    expect(signedOutVoteFor(null, NOW, p)?.optionId).toBe("opt-1");
  });
});

describe("describeSignedOutVote", () => {
  it("reads naturally after 'save your'", () => {
    expect(describeSignedOutVote(vote)).toBe("Yes for Friday 8 January");
    expect(describeSignedOutVote({ date: "2027-03-27", response: "maybe" })).toBe("Maybe for Saturday 27 March");
    expect(describeSignedOutVote({ date: "2026-12-25", response: "no" })).toBe("No for Friday 25 December");
  });
});
