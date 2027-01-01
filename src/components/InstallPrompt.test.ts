import { describe, expect, it } from "vitest";
import { isQuietRoute } from "./InstallPrompt";

describe("where the home screen card stays away", () => {
  it("never covers a form for logging in or making a login", () => {
    for (const page of ["/login", "/signup", "/forgot-password", "/reset-password"]) {
      expect(isQuietRoute(page), page).toBe(true);
    }
  });
  it("still shows on ordinary pages", () => {
    for (const page of ["/", "/stats", "/players", "/games", "/games/poll", "/account", "/how-it-works"]) {
      expect(isQuietRoute(page), page).toBe(false);
    }
  });
});
