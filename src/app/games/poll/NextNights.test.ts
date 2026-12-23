import { describe, expect, it } from "vitest";
import type { PollOption } from "@/lib/polls";
import { weekendLine } from "./next-nights-wording";

const night = (game_date: string): PollOption => ({
  id: game_date, poll_id: "p", game_date, start_time: "19:30:00", label: "", is_bank_holiday: false,
});
const [fri, sat, sun] = ["2026-12-25", "2026-12-26", "2026-12-27"].map(night);

describe("weekendLine", () => {
  it("says when a night is locked, whoever leads", () => {
    expect(weekendLine(sat, [fri], 5, 4)).toBe("Saturday's locked in");
  });
  it("says when a locked night has fallen short", () => {
    expect(weekendLine(sat, [fri], 4, 4)).toBe("Saturday's locked in");
    expect(weekendLine(sat, [fri], 3, 4)).toBe("Saturday's locked in, needs 1 more");
    expect(weekendLine(sat, [], 0, 4)).toBe("Saturday's locked in, needs 4 more");
  });
  it("invites the first vote", () => {
    expect(weekendLine(null, [], 0, 4)).toBe("No one's in yet. Be the first.");
  });
  it("counts down to enough players for one leader", () => {
    expect(weekendLine(null, [fri], 2, 4)).toBe("Friday leads, needs 2 more");
    expect(weekendLine(null, [fri], 3, 4)).toBe("Friday leads, needs 1 more");
    expect(weekendLine(null, [fri], 4, 4)).toBe("Friday has enough players");
    expect(weekendLine(null, [fri], 6, 4)).toBe("Friday has enough players");
  });
  it("never calls a tie a lead", () => {
    expect(weekendLine(null, [fri, sat], 2, 4)).toBe("Friday and Saturday are level, 2 more needed");
    expect(weekendLine(null, [fri, sat, sun], 4, 4)).toBe("Friday, Saturday and Sunday have enough players");
  });
});
