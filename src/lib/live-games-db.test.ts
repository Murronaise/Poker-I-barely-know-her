import { describe, expect, it } from "vitest";
import { isMissingSaveLiveGameRpc } from "./live-games-db";

// Mirrors games-db.test.ts's own test for isMissingSaveGameRpc — same two
// "function missing" codes, same reasoning (see save_live_game_cas's own
// fallback comment in live-games-db.ts).
describe("isMissingSaveLiveGameRpc", () => {
  it("recognises only the two 'function missing' codes", () => {
    expect(isMissingSaveLiveGameRpc({ code: "PGRST202" })).toBe(true);
    expect(isMissingSaveLiveGameRpc({ code: "42883" })).toBe(true);
    expect(isMissingSaveLiveGameRpc({ code: "42501" })).toBe(false);
    expect(isMissingSaveLiveGameRpc({ code: "23514" })).toBe(false);
    expect(isMissingSaveLiveGameRpc(null)).toBe(false);
  });
});
