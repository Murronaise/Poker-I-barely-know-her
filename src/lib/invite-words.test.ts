import { describe, expect, it } from "vitest";
import { hideInviteCodes, inviteCodeIn, inviteMessage, isInvitePath } from "./invite-words";

const CODE = "0VNQBcWqrH41yzhtC1aUfg";
const URL = `https://poker-i-barely-know-her.vercel.app/in/${CODE}`;

describe("inviteCodeIn", () => {
  it("finds the code in a link, or in the whole message", () => {
    expect(inviteCodeIn(URL)).toBe(CODE);
    expect(inviteCodeIn(`${URL}?fbclid=1`)).toBe(CODE);
    expect(inviteCodeIn(inviteMessage("Jake", 4, false, URL))).toBe(CODE);
  });
  it.each(["", "hello", CODE.slice(1), URL.slice(0, -1), `${URL}x`, "https://poker-i-barely-know-her.vercel.app/install"])("finds nothing in %s", (text) => {
    expect(inviteCodeIn(text)).toBeNull();
  });
});

describe("keeping codes out of logs", () => {
  it("hides them wherever they are", () => {
    expect(hideInviteCodes(`${URL}: broke on /in/${CODE}`)).not.toContain(CODE);
    expect(hideInviteCodes("/install: broke")).toBe("/install: broke");
    expect(hideInviteCodes("/join/hilltop-code and /g/hilltop-code/games: broke")).not.toContain("hilltop");
  });
  it("knows an invite's page", () => {
    expect(isInvitePath(`/in/${CODE}`)).toBe(true);
    expect(isInvitePath("/install")).toBe(false);
  });
});
