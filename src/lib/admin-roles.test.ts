import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  changeAdminRole,
  validateRoleChange,
  ROLE_LAST_ADMIN_BLOCKED,
  ROLE_SELF_BLOCKED,
} from "./admin-roles";

type Row = { user_id: string; player_name: string; is_admin: boolean; role?: string };

// A tiny in-memory stand-in for the `users` table. Supports exactly the
// query shapes admin-roles.ts uses: select/eq/maybeSingle, a head count of
// admins, and update/eq/eq/select.
function makeDb(rows: Row[], hooks: { afterUpdate?: (rows: Row[]) => void } = {}) {
  const from = (table?: string) => {
    const filters: [keyof Row, unknown][] = [];
    let mode: "select" | "count" | "update" = "select";
    let patch: Partial<Row> = {};
    const match = () => rows.filter((r) => filters.every(([k, v]) => r[k] === v));
    const builder: Record<string, unknown> = {};
    builder.select = (_cols?: string, opts?: { head?: boolean }) => {
      if (opts?.head) mode = "count";
      return builder;
    };
    builder.update = (p: Partial<Row>) => {
      mode = "update";
      patch = p;
      return builder;
    };
    builder.eq = (k: keyof Row, v: unknown) => {
      filters.push([k, v]);
      return mode === "update" ? thenable() : builder;
    };
    const thenable = () => {
      const t: Record<string, unknown> = {
        eq: builder.eq,
        select: () => {
          const hit = match();
          hit.forEach((r) => Object.assign(r, patch));
          hooks.afterUpdate?.(rows);
          return Promise.resolve({ data: hit.map((r) => ({ user_id: r.user_id })), error: null });
        },
        then: (res: (v: unknown) => unknown) => {
          match().forEach((r) => Object.assign(r, patch));
          return Promise.resolve({ error: null }).then(res);
        },
      };
      return t;
    };
    builder.maybeSingle = () => Promise.resolve({ data: table === "group_members" ? { role: match()[0]?.role ?? "cohost" } : (match()[0] ?? null), error: null });
    builder.then = (res: (v: unknown) => unknown) =>
      Promise.resolve({ count: match().length, error: null }).then(res);
    return builder;
  };
  return { sb: { from } as unknown as SupabaseClient, rows };
}

/** The first group's way of keeping it: on the login. */
const setIn = (sb: SupabaseClient) => async (userId: string, cohost: boolean) => {
  const { data, error } = await sb.from("users").update({ is_admin: cohost }).eq("user_id", userId).eq("is_admin", !cohost).select("user_id");
  return { changed: !!data?.length, failed: !!error };
};

const toby = (): Row => ({ user_id: "toby-uuid-0001", player_name: "Toby", is_admin: true });
const sam = (): Row => ({ user_id: "sam-uuid-00002", player_name: "Sam", is_admin: false });

describe("validateRoleChange", () => {
  it("accepts a user id and a boolean", () => {
    expect(validateRoleChange({ userId: "sam-uuid-00002", makeAdmin: true })).toEqual({
      userId: "sam-uuid-00002",
      makeAdmin: true,
    });
  });
  it("rejects anything else", () => {
    expect(validateRoleChange(null)).toBeNull();
    expect(validateRoleChange({ userId: "x", makeAdmin: true })).toBeNull();
    expect(validateRoleChange({ userId: "sam-uuid-00002", makeAdmin: "yes" })).toBeNull();
    expect(validateRoleChange({ makeAdmin: true })).toBeNull();
  });
});

describe("changeAdminRole", () => {
  it("grants admin to another player", async () => {
    const { sb, rows } = makeDb([toby(), sam()]);
    const r = await changeAdminRole(sb, { id: "toby-uuid-0001" }, { userId: "sam-uuid-00002", makeAdmin: true }, setIn(sb));
    expect(r).toEqual({ ok: true, isAdmin: true, playerName: "Sam", unchanged: false });
    expect(rows[1].is_admin).toBe(true);
  });

  it("revokes admin from another admin while one remains", async () => {
    const { sb, rows } = makeDb([toby(), { ...sam(), is_admin: true }]);
    const r = await changeAdminRole(sb, { id: "toby-uuid-0001" }, { userId: "sam-uuid-00002", makeAdmin: false }, setIn(sb));
    expect(r).toMatchObject({ ok: true, isAdmin: false, unchanged: false });
    expect(rows[1].is_admin).toBe(false);
    expect(rows[0].is_admin).toBe(true);
  });

  it("blocks changing your own flag, in both directions, without touching the DB", async () => {
    const { sb, rows } = makeDb([toby(), sam()]);
    const revoke = await changeAdminRole(sb, { id: "toby-uuid-0001" }, { userId: "toby-uuid-0001", makeAdmin: false }, setIn(sb));
    expect(revoke).toEqual({ ok: false, status: 403, error: ROLE_SELF_BLOCKED });
    const grant = await changeAdminRole(sb, { id: "toby-uuid-0001" }, { userId: "toby-uuid-0001", makeAdmin: true }, setIn(sb));
    expect(grant).toMatchObject({ ok: false, status: 403 });
    expect(rows[0].is_admin).toBe(true);
  });

  it("never lets a co-host demote the group's host", async () => {
    const { sb, rows } = makeDb([{ ...toby(), role: "host" }, { ...sam(), is_admin: true }]);
    const r = await changeAdminRole(sb, { id: "sam-uuid-00002" }, { userId: "toby-uuid-0001", makeAdmin: false }, setIn(sb));
    expect(r).toMatchObject({ ok: false, status: 403 });
    expect(rows[0].is_admin).toBe(true);
  });

  it("refuses to remove the last admin", async () => {
    const { sb, rows } = makeDb([{ ...sam(), is_admin: true }, { ...toby(), is_admin: false }]);
    const r = await changeAdminRole(sb, { id: "toby-uuid-0001" }, { userId: "sam-uuid-00002", makeAdmin: false }, setIn(sb));
    expect(r).toEqual({ ok: false, status: 409, error: ROLE_LAST_ADMIN_BLOCKED });
    expect(rows[0].is_admin).toBe(true);
  });

  it("rolls the demotion back if a simultaneous change left zero admins", async () => {
    const db = makeDb([toby(), { ...sam(), is_admin: true }], {
      // Another admin demotes Toby at the same instant Sam's demotion lands.
      afterUpdate: (rows) => {
        rows[0].is_admin = false;
      },
    });
    const r = await changeAdminRole(db.sb, { id: "toby-uuid-0001" }, { userId: "sam-uuid-00002", makeAdmin: false }, setIn(db.sb));
    expect(r).toEqual({ ok: false, status: 409, error: ROLE_LAST_ADMIN_BLOCKED });
    expect(db.rows[1].is_admin).toBe(true);
  });

  it("is a harmless no-op when the player already has that role", async () => {
    const { sb } = makeDb([toby(), sam()]);
    const r = await changeAdminRole(sb, { id: "toby-uuid-0001" }, { userId: "sam-uuid-00002", makeAdmin: false }, setIn(sb));
    expect(r).toMatchObject({ ok: true, unchanged: true });
  });

  it("404s for an account that doesn't exist", async () => {
    const { sb } = makeDb([toby()]);
    const r = await changeAdminRole(sb, { id: "toby-uuid-0001" }, { userId: "ghost-uuid-0003", makeAdmin: true }, setIn(sb));
    expect(r).toMatchObject({ ok: false, status: 404 });
  });
});
