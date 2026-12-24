// A pretend database for the tests that let the wrong people in. Like the real one with the
// server's key, it refuses nothing by itself: if anybody gets through, it's the code's fault.

export type Row = Record<string, unknown>;

export function pretendDb(
  db: Record<string, Row[]>,
  broken: (table: string, group: string | null) => boolean = () => false,
  rpc: (fn: string, args: Row) => unknown = (fn) => { throw new Error(`the pretend database doesn't know ${fn}()`); },
  storage: (url: URL, init: RequestInit) => unknown = () => [],
) {
  const members = () => db.group_members.filter((m) => m.user_id && !m.left_at);
  const VIEWS: Record<string, () => Row[]> = {
    group_people: () => members().map((m) => ({ group_id: m.group_id, user_id: m.user_id, player_name: m.display_name, is_admin: m.role !== "player" })),
    group_push_tokens: () => [],
    group_web_push_subscriptions: () => members().flatMap((m) => db.web_push_subscriptions.filter((s) => s.user_id === m.user_id).map((s) => ({ ...s, group_id: m.group_id }))),
    group_notification_preferences: () => [],
  };
  VIEWS.group_directory = VIEWS.group_people;

  const TESTS: Record<string, (a: string, b: string) => boolean> = { eq: (a, b) => a === b, neq: (a, b) => a !== b, gt: (a, b) => a > b, gte: (a, b) => a >= b, lt: (a, b) => a < b, lte: (a, b) => a <= b, like: (a, b) => a.startsWith(b.replace(/[%*]$/, "")), ilike: (a, b) => a.toLowerCase() === b.replace(/\\(.)/g, "$1").toLowerCase() };
  function fits(row: Row, key: string, value: string): boolean {
    if (value === "is.null") return row[key] == null;
    if (value === "not.is.null") return row[key] != null;
    if (value.startsWith("in.(")) return value.slice(4, -1).split(",").map((v) => v.replace(/"/g, "")).includes(String(row[key]));
    const [, how, what] = /^(\w+)\.([^]*)$/.exec(value)!;
    if (!TESTS[how]) {
      process.stdout.write(`the pretend database doesn't know ${key}=${value}\n`);
      throw new Error("see above");
    }
    return row[key] != null && TESTS[how](String(row[key]), what);
  }
  const NOT_FILTERS = ["select", "order", "limit", "offset", "columns", "on_conflict"];
  return async (address: string | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(address);
    const one = new Headers(init.headers).get("accept")?.includes("vnd.pgrst.object");
    const say = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "rpc/is_drop_outs_timer" || table === "rpc/is_blind_alerts_timer") return say(JSON.parse(String(init.body)).p_key === "right");
    if (url.pathname.startsWith("/storage/")) return say(storage(url, init));
    if (table.startsWith("rpc/")) return say(rpc(table.slice(4), JSON.parse(String(init.body))));
    if (broken(table, url.searchParams.get("group_id")?.slice(3) ?? url.searchParams.get("id")?.slice(3) ?? null)) return say({ message: "Marcus's row is broken" }, 400);
    const all = VIEWS[table]?.() ?? (db[table] ??= []);
    const filters = [...url.searchParams].filter(([k]) => !NOT_FILTERS.includes(k) && !k.includes("."));
    const hits = all.filter((r) => filters.every(([k, v]) => fits(r, k, v)));
    const back = (rows: Row[], status = 200) => {
      const got = rows.map((r) => ({
        ...r,
        ...(table === "games" ? { game_players: db.game_players.filter((p) => p.game_id === r.id && (url.searchParams.get("game_players.group_id")?.slice(3) ?? p.group_id) === p.group_id) } : {}),
      }));
      return one ? (got.length === 1 ? say(got[0], status) : say({ code: "PGRST116", details: `The result contains ${got.length} rows`, message: "not one" }, 406)) : say(got, status);
    };
    const method = init.method ?? "GET";
    if (method === "POST") {
      const rows = ([JSON.parse(String(init.body))].flat() as Row[]).map((r) => (table === "calendar_links" ? { key: `${r.user_id}`.replace(/\D/g, "").padEnd(64, "0"), ...r } : r));
      if (table === "push_sends" && rows.some((r) => all.some((x) => x.group_id === r.group_id && x.kind === r.kind && x.ref === r.ref))) return say({ code: "23505", message: "already there" }, 409);
      if (table === "cron_runs") db.cron_runs = [];
      db[table].push(...rows);
      return back(rows, 201);
    }
    if (method === "PATCH") for (const r of hits) Object.assign(r, JSON.parse(String(init.body)));
    if (method === "DELETE") db[table] = db[table].filter((r) => !hits.includes(r));
    return back(hits.map((r) => ({ ...r })));
  };
}
