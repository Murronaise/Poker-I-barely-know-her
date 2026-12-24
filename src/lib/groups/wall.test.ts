import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { groupFetch, keepToGroup, WALL_CODE } from "./wall";

const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";
const at = (path: string) => `https://db.example/rest/v1/${path}`;

/** What the real Supabase client sends, after the wall. */
function client() {
  const sent: { url: URL; method: string; body: unknown }[] = [];
  const send = (async (url: string, init?: RequestInit) => {
    sent.push({ url: new URL(url), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { sent, sb: createClient("https://db.example", "key", { auth: { persistSession: false }, global: { fetch: groupFetch(B, send) } }) };
}

describe("the wall between groups", () => {
  it("only reads, changes and deletes this group's rows", async () => {
    const { sent, sb } = client();
    await sb.from("games").select("id").or("id.eq.1,id.eq.2");
    await sb.from("games").select("*", { count: "exact", head: true });
    await sb.from("games").update({ location: "x" }).eq("id", "1");
    await sb.from("games").delete().eq("id", "1");
    expect(sent.map((s) => s.method)).toEqual(["GET", "HEAD", "PATCH", "DELETE"]);
    for (const s of sent) expect(s.url.searchParams.getAll("group_id")).toEqual([`eq.${B}`]);
  });

  it("can't be talked out of it by asking for another group", async () => {
    const { sent, sb } = client();
    await sb.from("games").select("id").eq("group_id", A);
    expect(sent[0].url.searchParams.getAll("group_id")).toEqual([`eq.${A}`, `eq.${B}`]);
    for (const row of [{ group_id: A }, [{ id: "1" }, { group_id: A }], { group_id: null }]) {
      expect(() => keepToGroup(B, at("games"), "POST", JSON.stringify(row))).toThrow("another group");
    }
    expect(() => keepToGroup(B, at("games?id=eq.1"), "PATCH", JSON.stringify({ group_id: A }))).toThrow("another group");
  });

  it("marks what's added, one row or many", async () => {
    const { sent, sb } = client();
    await sb.from("game_settlements").insert({ game_id: "1" });
    await sb.from("game_settlements").upsert([{ game_id: "1" }, { game_id: "2" }], { onConflict: "game_id,player_key" });
    expect(sent[0].body).toEqual({ game_id: "1", group_id: B });
    expect(sent[1].body).toEqual([{ game_id: "1", group_id: B }, { game_id: "2", group_id: B }]);
    // Without this the database would drop the mark and use group one.
    expect(sent[1].url.searchParams.get("columns")).toBe('"game_id","group_id"');
  });

  it("reads this group's own view of people, and won't change the person", async () => {
    const { sent, sb } = client();
    await sb.from("users").select("player_name").eq("user_id", "u");
    expect(sent[0].url.pathname).toBe("/rest/v1/group_people");
    expect(sent[0].url.searchParams.get("group_id")).toBe(`eq.${B}`);
    for (const verb of ["POST", "PATCH", "DELETE"]) expect(() => keepToGroup(B, at("users?user_id=eq.u"), verb, "{}")).toThrow("the person");
  });

  it("forgets a dead phone only by name", () => {
    expect(keepToGroup(B, at("push_tokens?token=in.(a,b)"), "DELETE").url).toBe(at("push_tokens?token=in.(a,b)"));
    expect(() => keepToGroup(B, at("push_tokens?token=neq.a"), "DELETE")).toThrow("the person");
    expect(() => keepToGroup(B, at("push_tokens?user_id=eq.u"), "DELETE")).toThrow("the person");
  });

  it("refuses anything it doesn't know about", () => {
    for (const path of ["site_visits", "feedback", "brand_new_table", "rpc/save_game", "Games", "games/x", ""]) expect(() => keepToGroup(B, at(path), "GET")).toThrow();
    expect(() => keepToGroup(B, "https://db.example/auth/v1/admin/users", "GET")).toThrow();
    expect(() => keepToGroup(B, at("games"), "PUT", "{}")).toThrow();
    expect(() => keepToGroup(B, at("games"), "POST", new Blob([]))).toThrow();
    expect(() => keepToGroup("", at("games"), "GET")).toThrow("no group");
  });

  it("keeps joined rows to the group too, and refuses joins it can't follow", () => {
    const url = new URL(keepToGroup(B, at("games?select=id,game_players(player_name,buy_in)"), "GET").url);
    expect([url.searchParams.get("group_id"), url.searchParams.get("game_players.group_id")]).toEqual([`eq.${B}`, `eq.${B}`]);
    for (const select of ["id,users(email)", "id,p:game_players(id)", "id,game_players!inner(id)", "id,game_players(id,games(id))", "id.count()", "game_players (id)", "...game_players(id)"]) {
      expect(() => keepToGroup(B, at(`games?select=${encodeURIComponent(select)}`), "GET"), select).toThrow("round the wall");
    }
  });

  it("answers no at once, and sends nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { sent, sb } = client();
    const { data, error } = await sb.from("site_visits").select("id");
    expect([data, error?.code, sent.length]).toEqual([null, WALL_CODE, 0]);
    expect((await sb.rpc("save_game")).error?.code).toBe(WALL_CODE);
  });

  it("tells a function which group it's for, and won't be told otherwise", async () => {
    const { sent, sb } = client();
    await sb.rpc("note_night_change", { p_option_id: "o" });
    expect(sent[0].body).toEqual({ p_option_id: "o", p_group: B });
    expect(() => keepToGroup(B, at("rpc/note_night_change"), "POST", JSON.stringify({ p_group: A }))).toThrow("another group");
    expect(() => keepToGroup(B, at("rpc/note_night_change?p_option_id=o"), "GET")).toThrow();
  });

  it("only sees its own group's details", () => {
    expect(new URL(keepToGroup(B, at("groups?select=name"), "GET").url).searchParams.get("id")).toBe(`eq.${B}`);
    expect(() => keepToGroup(B, at("groups"), "POST", "{}")).toThrow();
    expect(() => keepToGroup(B, at("groups"), "DELETE")).toThrow();
  });
});
