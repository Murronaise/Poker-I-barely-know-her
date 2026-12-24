// For tests only: just enough of Supabase for tv-screens.ts. Each call runs in
// one go when it's awaited, so calls made together interleave as real ones do.

import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
type Error = { code: string; message: string };

export function fakeTvDb({ missing = [], takenInserts = 0 }: { missing?: string[]; takenInserts?: number } = {}) {
  const tables: Record<string, Row[]> = { tv_screens: [], push_sends: [] };
  let ids = 0;
  let taken = takenInserts;

  const clashes = (table: string, row: Row) =>
    tables[table].some((r) =>
      table === "push_sends"
        ? r.kind === row.kind && r.ref === row.ref
        : r.key_hash === row.key_hash || (r.code === row.code && !r.confirmed_at && !r.forgotten_at),
    );

  const from = (table: string) => {
    const tests: ((r: Row) => boolean)[] = [];
    let action: "select" | "update" | "delete" | "insert" = "select";
    let values: Row = {};
    let sort: { key: string; up: boolean } | null = null;
    let most = Infinity;
    const run = (): { data: Row[] | null; error: Error | null } => {
      if (missing.includes(table)) return { data: null, error: { code: "PGRST205", message: "no such table" } };
      if (action === "insert") {
        if (table === "tv_screens" && taken > 0) taken--;
        else if (!clashes(table, values)) {
          tables[table].push({ id: `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`, confirmed_at: null, forgotten_at: null, last_seen_at: null, ...values });
          return { data: null, error: null };
        }
        return { data: null, error: { code: "23505", message: "duplicate key" } };
      }
      let hit = tables[table].filter((r) => tests.every((t) => t(r)));
      if (action === "update") hit.forEach((r) => Object.assign(r, values));
      if (action === "delete") tables[table] = tables[table].filter((r) => !hit.includes(r));
      if (sort) {
        const { key, up } = sort;
        hit = [...hit].sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (up ? 1 : -1));
      }
      return { data: hit.slice(0, most).map((r) => ({ ...r })), error: null };
    };
    const where = (test: (r: Row) => boolean) => (tests.push(test), q);
    const q = {
      select: () => q,
      insert: (row: Row) => ((action = "insert"), (values = row), q),
      update: (patch: Row) => ((action = "update"), (values = patch), q),
      delete: () => ((action = "delete"), q),
      eq: (k: string, v: unknown) => where((r) => r[k] === v),
      is: (k: string, v: null) => where((r) => (r[k] ?? null) === v),
      not: (k: string, _is: "is", v: null) => where((r) => (r[k] ?? null) !== v),
      in: (k: string, v: unknown[]) => where((r) => v.includes(r[k])),
      gt: (k: string, v: string) => where((r) => String(r[k]) > v),
      lt: (k: string, v: string) => where((r) => String(r[k]) < v),
      lte: (k: string, v: string) => where((r) => String(r[k]) <= v),
      order: (key: string, o: { ascending: boolean }) => ((sort = { key, up: o.ascending }), q),
      limit: (n: number) => ((most = n), q),
      maybeSingle: () => Promise.resolve().then(() => {
        const { data, error } = run();
        return { data: data?.[0] ?? null, error };
      }),
      then: <T>(ok: (v: ReturnType<typeof run>) => T) => Promise.resolve().then(run).then(ok),
    };
    return q;
  };

  return { sb: { from } as unknown as SupabaseClient, tables };
}
