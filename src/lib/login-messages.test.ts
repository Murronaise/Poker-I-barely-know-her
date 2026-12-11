import { describe, it, expect } from "vitest";
import { loginMessageFor } from "./login-messages";

describe("loginMessageFor", () => {
  it("returns fixed text for known codes", () => {
    expect(loginMessageFor("password-updated")).toBe("Password updated. Please log in.");
    expect(loginMessageFor("login-required")).toBe("Please log in to continue.");
  });
  it("ignores arbitrary text and odd keys", () => {
    expect(loginMessageFor("Your account is locked, text 07123")).toBe("");
    expect(loginMessageFor("toString")).toBe("");
    expect(loginMessageFor("__proto__")).toBe("");
    expect(loginMessageFor(null)).toBe("");
    expect(loginMessageFor("")).toBe("");
  });
});
