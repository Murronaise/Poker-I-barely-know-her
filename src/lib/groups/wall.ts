// The wall between one group and the next, for everything the server reads and
// writes. The service-role key skips the database's own access rules, so this
// stands in for them: it sits between the Supabase client and the network and
// makes every request about one group, whatever the code asking for it says.
//
//   - reading, changing or deleting only ever touches that group's rows
//   - anything added is marked as that group's
//   - `users`, `players` and the like cover everybody, so they're swapped for
//     that group's own view of its people (supabase/migrations/20261231_groups_site.sql)
//   - anything it doesn't know about is refused, not let through
//
// A new table needs adding here before the server can use it for a group.

/** Toby's group: the one that was here before there were groups. */
export const GROUP_ONE = "00000000-0000-4000-8000-000000000001";

/** Tables with a group_id. */
export const GROUP_TABLES: ReadonlySet<string> = new Set([
  "app_settings", "audit_log", "blind_alerts", "calendar_links", "chip_count_requests", "deleted_games", "game_events", "game_notes", "game_photos",
  "game_players", "game_reactions", "game_settlements", "game_side_bets", "games", "group_members", "join_requests", "live_games", "night_changes",
  "payment_claims", "player_aliases", "player_invites", "points_nights", "poll_options", "polls", "push_sends", "rsvps", "tv_screens",
]);

/** Tables about people, and the group's own view that's read instead. */
export const PEOPLE_VIEWS: Readonly<Record<string, string>> = {
  users: "group_people",
  user_directory: "group_directory",
  players: "group_players",
  push_tokens: "group_push_tokens",
  web_push_subscriptions: "group_web_push_subscriptions",
  notification_preferences: "group_notification_preferences",
};

/** Database functions that take the group as p_group, and keep to it. */
export const GROUP_FUNCTIONS: ReadonlySet<string> = new Set([
  "answer_host", "answer_join", "ask_for_host", "close_group", "keep_group", "leave_group", "note_night_change", "offer_host", "remove_member", "save_game", "save_group_settings", "save_live_game_cas", "stop_claim",
]);

/** A phone that's stopped taking alerts can be forgotten, but only by naming it. */
const FORGETTABLE: Readonly<Record<string, string>> = { push_tokens: "token", web_push_subscriptions: "endpoint" };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export class GroupWallError extends Error {
  constructor(message: string) {
    super(`[groups] ${message}`);
    this.name = "GroupWallError";
  }
}

/** The error code on anything refused here, rather than by the database. */
export const WALL_CODE = "GROUP_WALL";

export type WalledRequest = { url: string; body: BodyInit | null | undefined };

/** The same request, kept to one group. Throws if it can't be. */
export function keepToGroup(groupId: string, input: string, method: string, body?: BodyInit | null): WalledRequest {
  if (!UUID.test(groupId)) throw new GroupWallError("no group given");
  const url = new URL(input);
  // Files are reached by the path kept on a row, and the row's behind the wall.
  if (url.pathname.startsWith("/storage/v1/")) return { url: input, body };
  const fn = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname)?.[1];
  if (fn) {
    if (!GROUP_FUNCTIONS.has(fn) || method.toUpperCase() !== "POST") throw new GroupWallError(`${fn}() doesn't keep to a group`);
    const given = parse(fn, body) as Record<string, unknown>;
    if (given.p_group !== undefined && given.p_group !== groupId) throw new GroupWallError(`${fn}() was asked for another group`);
    return { url: input, body: JSON.stringify({ ...given, p_group: groupId }) };
  }
  const table = /^\/rest\/v1\/([a-z_]+)$/.exec(url.pathname)?.[1];
  if (!table) throw new GroupWallError(`${url.pathname} isn't something a group can use`);
  // A night can bring its players with it. The rows joined on have to be this
  // group's too, and only plain joins are understood.
  for (const select of url.searchParams.getAll("select")) {
    const joined = [...select.matchAll(/(?:^|,)([a-z_]+)\([^()]*\)/g)].map((m) => m[1]);
    if (joined.length !== select.split("(").length - 1 || !joined.every((t) => GROUP_TABLES.has(t))) {
      throw new GroupWallError(`that way of joining other tables to ${table} would go round the wall`);
    }
    for (const t of joined) url.searchParams.append(`${t}.group_id`, `eq.${groupId}`);
  }

  const verb = method.toUpperCase();
  const reading = verb === "GET" || verb === "HEAD";

  const view = PEOPLE_VIEWS[table];
  if (view) {
    const key = FORGETTABLE[table];
    if (verb === "DELETE" && key && /^(eq|in)\./.test(url.searchParams.get(key) ?? "")) return { url: input, body };
    if (!reading) throw new GroupWallError(`${table} belongs to the person, not the group`);
    url.pathname = `/rest/v1/${view}`;
  } else if (table === "groups") {
    if (!reading && verb !== "PATCH") throw new GroupWallError("a group can't add or remove groups");
    url.searchParams.append("id", `eq.${groupId}`);
    return { url: url.toString(), body };
  } else if (!GROUP_TABLES.has(table)) {
    throw new GroupWallError(`${table} doesn't belong to a group`);
  }

  if (verb === "POST") {
    // When several rows are sent the client lists their columns, and the
    // database ignores any that aren't on the list.
    const columns = url.searchParams.get("columns");
    if (columns !== null && !columns.includes('"group_id"')) url.searchParams.set("columns", `${columns},"group_id"`);
    const rows: unknown = parse(table, body);
    const marked = Array.isArray(rows) ? rows.map((r) => mark(table, r, groupId)) : mark(table, rows, groupId);
    return { url: url.toString(), body: JSON.stringify(marked) };
  }
  if (!reading && verb !== "PATCH" && verb !== "DELETE") throw new GroupWallError(`${verb} isn't allowed on ${table}`);
  // Added on top of any filter that's there already: both have to be true.
  url.searchParams.append("group_id", `eq.${groupId}`);
  if (verb === "PATCH") {
    const change = parse(table, body);
    if (Array.isArray(change)) throw new GroupWallError(`can't tell what to change in ${table}`);
    return { url: url.toString(), body: JSON.stringify(sameGroup(table, change, groupId)) };
  }
  return { url: url.toString(), body };
}

function parse(table: string, body: BodyInit | null | undefined): unknown {
  if (typeof body !== "string") throw new GroupWallError(`can't read what's being saved to ${table}`);
  return JSON.parse(body);
}

function sameGroup(table: string, row: unknown, groupId: string): Record<string, unknown> {
  if (typeof row !== "object" || row === null || Array.isArray(row)) throw new GroupWallError(`can't read what's being saved to ${table}`);
  const given = (row as Record<string, unknown>).group_id;
  if (given !== undefined && given !== groupId) throw new GroupWallError(`that ${table} row is marked for another group`);
  return row as Record<string, unknown>;
}

const mark = (table: string, row: unknown, groupId: string) => ({ ...sameGroup(table, row, groupId), group_id: groupId });

/** A `fetch` for a Supabase client that can only see one group. */
export function groupFetch(groupId: string, send: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    if (typeof input !== "string" && !(input instanceof URL)) throw new GroupWallError("can't check this kind of request");
    let kept: WalledRequest;
    try {
      kept = keepToGroup(groupId, String(input), init?.method ?? "GET", init?.body);
    } catch (err) {
      // An answer, not a throw: the client takes a throw for a lost signal and
      // tries again for several seconds.
      const message = err instanceof Error ? err.message : String(err);
      console.error(message);
      return new Response(JSON.stringify({ code: WALL_CODE, message }), { status: 403, headers: { "content-type": "application/json" } });
    }
    return send(kept.url, { ...init, body: kept.body });
  };
}
