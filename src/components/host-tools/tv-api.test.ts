import { describe, expect, it } from "vitest";
import { NO_SIGNAL, rankFromKey, readReply, spokenCard } from "./tv-api";

describe("rankFromKey", () => {
  it("takes the figures, the faces in either case, and 1 or T for the ten", () => {
    expect(["2", "9", "1", "t", "T", "j", "Q", "k", "a"].map(rankFromKey)).toEqual(["2", "9", "T", "T", "T", "J", "Q", "K", "A"]);
  });

  it("ignores everything else", () => {
    for (const key of ["0", "b", "r", " ", "Enter", "Tab", "Backspace", "Shift", "F1"]) expect(rankFromKey(key)).toBeNull();
  });
});

describe("readReply", () => {
  it("passes a good answer on", () => {
    expect(readReply(200, { ok: true, tvs: [] })).toEqual({ ok: true, data: { ok: true, tvs: [] } });
  });

  it("shows the server's own words", () => {
    expect(readReply(429, { ok: false, error: "Too many tries. Give it ten minutes." })).toEqual({
      ok: false, status: 429, error: "Too many tries. Give it ten minutes.",
    });
  });

  it("treats an answer that isn't ours as the signal", () => {
    expect(readReply(504, null)).toEqual({ ok: false, status: 0, error: NO_SIGNAL });
    expect(readReply(200, null)).toEqual({ ok: false, status: 0, error: NO_SIGNAL });
  });

  it("doesn't show a bare 'unauthorised'", () => {
    expect(readReply(401, { ok: false, error: "unauthorised" })).toMatchObject({ status: 401, error: "Log in again to use the TV." });
  });
});

describe("spokenCard", () => {
  it("says the card", () => {
    expect([spokenCard("7"), spokenCard("T"), spokenCard("K")]).toEqual(["7 of spades", "10 of spades", "King of spades"]);
  });
});
