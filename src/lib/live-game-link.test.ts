import { describe, expect, it } from "vitest";
import { pickLiveGameLink } from "./live-game-link";

describe("pickLiveGameLink", () => {
  it("sends the host back to the table", () => {
    expect(pickLiveGameLink({ viewer: "admin", resumableId: "g1", watchableId: "g1" })).toEqual({
      gameId: "g1",
      href: "/games/g1",
      role: "host",
    });
  });

  it("sends a player to the watch screen", () => {
    expect(pickLiveGameLink({ viewer: "player", resumableId: null, watchableId: "g1" })).toEqual({
      gameId: "g1",
      href: "/games/g1/watch",
      role: "player",
    });
  });

  it("never gives a player the host's link, even if they opened the host's address", () => {
    expect(pickLiveGameLink({ viewer: "player", resumableId: "g1", watchableId: "g1" })?.href).toBe("/games/g1/watch");
    // The game has finished, but its id is still on their phone.
    expect(pickLiveGameLink({ viewer: "player", resumableId: "g1", watchableId: null })).toBeNull();
  });

  it("still gets a host with no signal back to their own table", () => {
    expect(pickLiveGameLink({ viewer: "unsure", resumableId: "g1", watchableId: null })).toEqual({
      gameId: "g1",
      href: "/games/g1",
      role: "host",
    });
    expect(pickLiveGameLink({ viewer: "unsure", resumableId: null, watchableId: "g2" })?.role).toBe("player");
  });

  it("lets someone who isn't logged in carry on a game run on their own device", () => {
    expect(pickLiveGameLink({ viewer: "guest", resumableId: "g1", watchableId: null })?.href).toBe("/games/g1");
    expect(pickLiveGameLink({ viewer: "guest", resumableId: null, watchableId: "g1" })).toBeNull();
  });

  it("shows nothing while it's still finding out who's holding the phone", () => {
    expect(pickLiveGameLink({ viewer: null, resumableId: "g1", watchableId: "g1" })).toBeNull();
  });
});
