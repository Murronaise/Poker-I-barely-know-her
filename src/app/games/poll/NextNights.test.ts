import { describe, expect, it } from "vitest";
import type { OptionTally, PollOption } from "@/lib/polls";
import { weekendLine } from "./next-nights-wording";

function night(game_date: string): PollOption {
  return { id: game_date, poll_id: "p", game_date, start_time: "19:00:00", label: "", is_bank_holiday: false };
}

function tallies(option: PollOption, yes: number): Map<string, OptionTally> {
  return new Map([[option.id, { optionId: option.id, yes, maybe: 0, no: 0, voters: { yes: [], maybe: [], no: [] } }]]);
}

const friday = night("2027-01-01");
const saturday = night("2027-01-02");

describe("weekendLine", () => {
  it("invites the first vote when no one is in", () => {
    expect(weekendLine(null, null, new Map(), 4)).toBe("No one's in yet. Be the first.");
  });

  it("says how many more the leader needs", () => {
    expect(weekendLine(null, friday, tallies(friday, 2), 4)).toBe("Friday leads, needs 2 more");
  });

  it("handles being one short", () => {
    expect(weekendLine(null, friday, tallies(friday, 3), 4)).toBe("Friday leads, needs 1 more");
  });

  it("says there are enough players at the quorum", () => {
    expect(weekendLine(null, saturday, tallies(saturday, 4), 4)).toBe("Saturday has enough players");
  });

  it("says the same above the quorum", () => {
    expect(weekendLine(null, friday, tallies(friday, 7), 4)).toBe("Friday has enough players");
  });

  it("follows the quorum it is given", () => {
    expect(weekendLine(null, friday, tallies(friday, 4), 6)).toBe("Friday leads, needs 2 more");
  });

  it("puts a locked night ahead of the vote leader", () => {
    expect(weekendLine(saturday, friday, tallies(friday, 5), 4)).toBe("Saturday's locked in");
  });

  it("reports a locked night even with no votes", () => {
    expect(weekendLine(saturday, null, new Map(), 4)).toBe("Saturday's locked in");
  });
});
