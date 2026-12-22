import { describe, expect, it } from "vitest";
import { matchRoster } from "./last-game-setup";

describe("matchRoster", () => {
  const roster = ["Alex", "Jo", "Sam"];

  it("uses the roster's spelling and keeps the order asked for", () => {
    expect(matchRoster(["sam", "ALEX"], roster)).toEqual(["Sam", "Alex"]);
  });

  it("leaves out anyone who isn't on the roster, and repeats", () => {
    expect(matchRoster(["Jo", "Pat", "jo"], roster)).toEqual(["Jo"]);
  });

  it("picks up a name once the roster has it", () => {
    expect(matchRoster(["Jo", "Pat"], [...roster, "Pat"])).toEqual(["Jo", "Pat"]);
  });
});
