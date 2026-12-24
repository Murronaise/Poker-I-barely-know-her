import { describe, expect, it, vi } from "vitest";
import { NOT_ALLOWED, plainError } from "./plain-error";
import { makeSureGone, makeSureLoggedIn } from "./really-gone";

const rows = (data: unknown[] | null, message?: string) => vi.fn(async () => ({ data, error: message ? { message } : null }));

describe("makeSureGone", () => {
  it("doesn't look again when something was removed", async () => {
    const look = rows([{ id: 1 }]);
    await makeSureGone([{ id: 1 }], look);
    expect(look).not.toHaveBeenCalled();
  });
  it("is happy if there was nothing left to remove", async () => {
    await expect(makeSureGone([], rows([]))).resolves.toBeUndefined();
  });
  it("says so when it's still there, or when it can't tell", async () => {
    await expect(makeSureGone([], rows([{ id: 1 }]))).rejects.toThrow(NOT_ALLOWED);
    await expect(makeSureGone(null, rows(null, "no"))).rejects.toEqual({ message: "no" });
  });
  it("is worded so people get to read it", () => {
    expect(plainError(new Error(NOT_ALLOWED), "other")).toBe(NOT_ALLOWED);
    expect(plainError({ message: 'new row violates row-level security policy for table "rsvps"' }, "other")).toBe(NOT_ALLOWED);
  });
});

describe("makeSureLoggedIn", () => {
  const sb = (user: object | null) => ({ auth: { getUser: vi.fn(async () => ({ data: { user } })) } }) as never;
  it("only minds when nothing was removed and the login's gone", async () => {
    await expect(makeSureLoggedIn(sb(null), [{ id: 1 }])).resolves.toBeUndefined();
    await expect(makeSureLoggedIn(sb({ id: "u" }), [])).resolves.toBeUndefined();
    await expect(makeSureLoggedIn(sb(null), [])).rejects.toThrow(NOT_ALLOWED);
  });
});
