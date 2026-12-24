import { describe, expect, it } from "vitest";
import { DELETE_ACCOUNT_ADMIN_BLOCKED, DELETE_ACCOUNT_GENERIC_FAILURE } from "./delete-account";
import { NO_SIGNAL, plainError } from "./plain-error";

const OOPS = "Couldn't save that. Try again.";
const say = (message: unknown) => plainError(message, OOPS);

describe("plainError", () => {
  it("says there's no signal, whichever browser it is", () => {
    for (const m of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource.", "TypeError: Failed to fetch"]) {
      expect(say(new TypeError(m))).toBe(NO_SIGNAL);
    }
  });

  it("keeps sentences written for people", () => {
    for (const m of ["Harry didn't play in this game.", "Too many tries. Give it ten minutes.", "For security purposes, you can only request this after 43 seconds."]) {
      expect(say(new Error(m))).toBe(m);
    }
  });

  it("keeps what deleting an account says", () => {
    for (const m of [DELETE_ACCOUNT_ADMIN_BLOCKED, DELETE_ACCOUNT_GENERIC_FAILURE]) expect(say(m)).toBe(m);
  });

  it("never shows technical messages", () => {
    for (const m of [
      "rsvps fetch: permission denied for table rsvps",
      "Couldn't record that: duplicate key value violates unique constraint.",
      'new row violates row-level security policy for table "rsvps"',
      "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON",
      "{}",
      "",
    ]) {
      expect(say(new Error(m))).toBe(OOPS);
    }
    expect(say(undefined)).toBe(OOPS);
    expect(say(null)).toBe(OOPS);
  });

  it("puts the sign-in service's words into plain ones", () => {
    expect(say({ message: "Invalid login credentials" })).toBe("Email or password doesn't match our records.");
    expect(say("unauthorised")).toBe("You've been logged out. Log in and try again.");
    expect(say("admin only")).toBe("Only the host can do that.");
    expect(say("User already registered")).toMatch(/already an account/);
  });
});
