import { describe, expect, it } from "vitest";
import { nightCountdown, pickNextGame, workOutNextGame } from "./next-game";
import { voterIds, type NextGameData } from "./next-game-data";

const options = [
  { id: "b", game_date: "2027-01-02" },
  { id: "a", game_date: "2026-12-26" },
  { id: "old", game_date: "2026-12-19" },
];

describe("pickNextGame", () => {
  it("sorts upcoming dates and confirms nothing without a lock", () => {
    const { upcoming, confirmed } = pickNextGame(options, new Set(), new Set([null]), "2026-12-21");
    expect(upcoming.map((o) => o.id)).toEqual(["a", "b"]);
    expect(confirmed).toBeUndefined();
  });

  it("confirms a locked date, including next year's", () => {
    const { confirmed } = pickNextGame(options, new Set(["2027-01-02"]), new Set(), "2026-12-21");
    expect(confirmed?.id).toBe("b");
  });

  it("confirms a poll's confirmed option and ignores past locks", () => {
    const { confirmed } = pickNextGame(options, new Set(["2026-12-19"]), new Set(["a"]), "2026-12-21");
    expect(confirmed?.id).toBe("a");
  });
});

describe("nightCountdown", () => {
  it("counts in days, then weeks, across a year end and a clock change", () => {
    expect(nightCountdown("2026-12-21", "2026-12-21")).toBe("Tonight");
    expect(nightCountdown("2026-12-22", "2026-12-21")).toBe("Tomorrow");
    expect(nightCountdown("2027-01-02", "2026-12-21")).toBe("In 12 days");
    expect(nightCountdown("2027-01-29", "2026-12-21")).toBe("In 6 weeks");
    expect(nightCountdown("2027-03-29", "2027-03-27")).toBe("In 2 days");
  });
});

describe("workOutNextGame", () => {
  const night = (id: string, game_date: string) => ({ id, game_date, poll_id: "p", start_time: "19:00:00", label: "", is_bank_holiday: false });
  const vote = (poll_option_id: string, user_id: string, response: "yes" | "maybe" | "no" = "yes", added_by: string | null = null) => ({ poll_option_id, user_id, response, added_by });
  const person = (userId: string, name: string) => ({ userId, name, avatarUrl: null });
  // The first weekend of January 2027: Friday the 1st and Saturday the 2nd.
  const data: NextGameData = {
    confirmedOptionIds: [null],
    options: [night("fri", "2027-01-01"), night("sat", "2027-01-02")],
    rsvps: [vote("sat", "b"), vote("sat", "a", "yes", "host"), vote("fri", "a", "no")],
    lockedDates: [],
    voters: [person("b", "Zed"), person("a", "Amy"), person("host", "Hal")],
    lastPointsNight: "",
  };
  const today = { todayIso: "2026-12-23" };

  it("counts a points night as played", () => {
    const next = workOutNextGame({ ...data, lockedDates: ["2027-01-01", "2027-01-02"], lastPointsNight: "2027-01-01" }, { userId: null, todayIso: "2027-01-01" });
    expect(next).toMatchObject({ kind: "confirmed", dateIso: "2027-01-02" });
  });

  it("shows the night in front, with faces in name order and nothing of my own while signed out", () => {
    const next = workOutNextGame(data, { userId: null, ...today });
    expect(next).toMatchObject({ kind: "open", signedIn: false, voted: false });
    if (next?.kind !== "open") return;
    expect(next.leader).toMatchObject({ yes: 2, myVote: null, addedBy: null });
    expect(next.leader?.nights.map((n) => n.id)).toEqual(["sat"]);
    expect(next.leader?.voters.map((v) => v.name)).toEqual(["Amy", "Zed"]);
  });

  it("works out my vote, and who added it", () => {
    const next = workOutNextGame(data, { userId: "a", ...today });
    expect(next).toMatchObject({ signedIn: true, voted: true, leader: { myVote: "yes", addedBy: "Hal" } });
    const unnamed = workOutNextGame({ ...data, voters: [] }, { userId: "a", ...today });
    expect(unnamed).toMatchObject({ leader: { addedBy: "the host", voters: [] } });
  });

  it("keeps level nights together, with no single answer of mine", () => {
    const level = { ...data, rsvps: [vote("fri", "a"), vote("sat", "b")] };
    const next = workOutNextGame(level, { userId: "a", ...today });
    expect(next).toMatchObject({ leader: { yes: 1, myVote: null } });
    expect(next?.kind === "open" && next.leader?.nights.length).toBe(2);
  });

  it("shows a locked-in night ahead of the votes", () => {
    const next = workOutNextGame({ ...data, lockedDates: ["2027-01-01"] }, { userId: "a", ...today });
    expect(next).toMatchObject({ kind: "confirmed", dateIso: "2027-01-01", countdown: "In 9 days", yes: 0, myVote: "no", voters: [] });
  });

  it("drops nights that are over, by the day or because the game's been played", () => {
    const locked = { ...data, lockedDates: ["2027-01-01"] };
    expect(workOutNextGame(locked, { userId: null, todayIso: "2027-01-02" })).toMatchObject({ kind: "open" });
    expect(workOutNextGame(locked, { userId: null, todayIso: "2027-01-01", playedThrough: "2027-01-01" })).toMatchObject({ kind: "open" });
    expect(workOutNextGame(locked, { userId: null, todayIso: "2027-01-03" })).toBeNull();
    expect(workOutNextGame({ ...data, options: [] }, { userId: null, ...today })).toBeNull();
  });

  it("asks for the names of everyone who's in, and of hosts who answered for someone", () => {
    expect(voterIds(data.rsvps).sort()).toEqual(["a", "b", "host"]);
  });
});
