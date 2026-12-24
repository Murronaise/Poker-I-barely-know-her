import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/night-changes", () => ({ noteAccountGoing: vi.fn() }));

import { noteAccountGoing } from "@/lib/night-changes";
import {
  deleteOwnAccount,
  DELETE_ACCOUNT_ADMIN_BLOCKED,
  DELETE_ACCOUNT_GENERIC_FAILURE,
} from "./delete-account";

// ---------------------------------------------------------------------------
// A minimal fake service-role client: the `users` table lookup
// isAdminDb()/lookupIsAdmin() does (select is_admin, eq email, eq is_admin
// true, limit 1), plus a mockable `auth.admin.deleteUser`. Mirrors the fake
// query builder in game-confirm.test.ts.
// ---------------------------------------------------------------------------
function makeClient(opts: {
  isAdminRow?: { is_admin: boolean } | null;
  deleteUserError?: { message: string } | null;
  hosts?: boolean;
}) {
  const deleteUser = vi.fn(async (_id: string) => ({
    data: {},
    error: opts.deleteUserError ?? null,
  }));

  const wiped: string[] = [];
  const from = vi.fn((table: string) => {
    const builder: Record<string, unknown> = {};
    const chain = () => {
      const fn = vi.fn(() => builder);
      return fn;
    };
    builder.select = chain();
    builder.eq = chain();
    builder.is = chain();
    builder.limit = vi.fn(async () => ({
      data: table === "group_members" ? (opts.hosts ? [{ id: "m" }] : []) : opts.isAdminRow ? [opts.isAdminRow] : [],
      error: null,
    }));
    builder.delete = () => ({
      eq: async (column: string, value: string) => {
        wiped.push(`${table}.${column}=${value}`);
        return { error: null };
      },
    });
    return builder;
  });

  const client = {
    from,
    auth: { admin: { deleteUser } },
  } as unknown as SupabaseClient;

  return { client, deleteUser, wiped };
}

describe("deleteOwnAccount", () => {
  it("rejects with no id, before touching the DB at all", async () => {
    const { client, deleteUser } = makeClient({});
    const result = await deleteOwnAccount(client, { id: "", email: "a@example.com" });
    expect(result).toEqual({ ok: false, status: 400, error: "missing user id" });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("takes their visits out of the log too, but only once the account's gone", async () => {
    const gone = makeClient({});
    expect(await deleteOwnAccount(gone.client, { id: "u9", email: "a@example.com" })).toEqual({ ok: true });
    expect(gone.wiped).toEqual(["site_visits.visitor_key=u:u9"]);
    const stuck = makeClient({ deleteUserError: { message: "no" } });
    await deleteOwnAccount(stuck.client, { id: "u9", email: "a@example.com" });
    expect(stuck.wiped).toEqual([]);
  });

  it("won't leave a group with nobody to run it", async () => {
    const { client, deleteUser } = makeClient({ hosts: true });
    expect(await deleteOwnAccount(client, { id: "u9", email: "a@example.com" })).toMatchObject({ ok: false, status: 409 });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("blocks an admin account from self-deleting, and never calls deleteUser", async () => {
    const { client, deleteUser } = makeClient({ isAdminRow: { is_admin: true } });
    const result = await deleteOwnAccount(client, { id: "admin-1", email: "toby@example.com" });
    expect(result).toEqual({ ok: false, status: 403, error: DELETE_ACCOUNT_ADMIN_BLOCKED });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("deletes a non-admin account, passing through exactly the caller's own id", async () => {
    const { client, deleteUser } = makeClient({ isAdminRow: null });
    const result = await deleteOwnAccount(client, { id: "player-42", email: "player@example.com" });
    expect(result).toEqual({ ok: true });
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledWith("player-42");
  });

  it("notes them out of any locked-in night first, while there's still a name to give the host", async () => {
    const { client, deleteUser } = makeClient({ isAdminRow: null });
    vi.mocked(noteAccountGoing).mockClear();
    await deleteOwnAccount(client, { id: "player-42", email: "player@example.com" });
    expect(noteAccountGoing).toHaveBeenCalledWith(client, "player-42", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(vi.mocked(noteAccountGoing).mock.invocationCallOrder[0]).toBeLessThan(deleteUser.mock.invocationCallOrder[0]);
  });

  it("never uses any id other than the one passed in — not the email, not a guess", async () => {
    const { client, deleteUser } = makeClient({ isAdminRow: null });
    await deleteOwnAccount(client, { id: "the-real-id", email: "someone@example.com" });
    const calledWith = deleteUser.mock.calls[0]?.[0];
    expect(calledWith).toBe("the-real-id");
    expect(calledWith).not.toBe("someone@example.com");
  });

  it("turns the known polls.created_by NOT NULL bug into the friendly generic message, not a raw DB error", async () => {
    const { client } = makeClient({
      isAdminRow: null,
      deleteUserError: {
        message: 'null value in column "created_by" of relation "polls" violates not-null constraint',
      },
    });
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await deleteOwnAccount(client, { id: "player-1", email: "player@example.com" });
    expect(result).toEqual({ ok: false, status: 500, error: DELETE_ACCOUNT_GENERIC_FAILURE });
    // The raw Postgres message is logged server-side for debugging...
    expect(errSpy).toHaveBeenCalled();
    const loggedArgs = errSpy.mock.calls.flat().join(" ");
    expect(loggedArgs).toMatch(/polls\.created_by/i);
    // ...but never appears in what's returned to the client.
    expect(JSON.stringify(result)).not.toMatch(/relation|constraint|column/i);
    errSpy.mockRestore();
  });

  it("turns any other deleteUser failure into the same friendly generic message", async () => {
    const { client } = makeClient({
      isAdminRow: null,
      deleteUserError: { message: "some unrelated internal GoTrue error" },
    });
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await deleteOwnAccount(client, { id: "player-1", email: "player@example.com" });
    expect(result).toEqual({ ok: false, status: 500, error: DELETE_ACCOUNT_GENERIC_FAILURE });
    expect(JSON.stringify(result)).not.toMatch(/GoTrue/i);
    errSpy.mockRestore();
  });

  it("deletes nothing when it can't tell whether they run a group", async () => {
    const deleteUser = vi.fn(async () => ({ data: {}, error: null }));
    const client = {
      from: vi.fn(() => {
        throw new Error("network blip");
      }),
      auth: { admin: { deleteUser } },
    } as unknown as SupabaseClient;

    const result = await deleteOwnAccount(client, { id: "player-1", email: "player@example.com" });
    expect(result).toEqual({ ok: false, status: 500, error: DELETE_ACCOUNT_GENERIC_FAILURE });
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
