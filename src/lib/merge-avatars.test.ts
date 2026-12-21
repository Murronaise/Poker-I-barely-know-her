import { describe, expect, it } from "vitest";
import { mergeAvatarMaps } from "./merge-avatars";

describe("mergeAvatarMaps", () => {
  it("lets the server win, fills gaps and ignores blob links", () => {
    expect(
      mergeAvatarMaps(
        { Toby: "server.jpg" },
        { Toby: "old.jpg", Ann: "ann.jpg", Bob: "blob:http://x/1" },
      ),
    ).toEqual({ Toby: "server.jpg", Ann: "ann.jpg" });
  });
});
