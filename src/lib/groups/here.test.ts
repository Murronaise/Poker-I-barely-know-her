import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHere, groupIs, loginFetch, OWN_LOGIN } from "./here";
import { GROUP_ONE } from "./wall";

const HILLTOP = "00000000-0000-4000-8000-000000000002";

/** The phone's client, on a page. */
function on(path: string, patience = 5) {
  vi.stubGlobal("window", { location: { pathname: path } });
  const sent: string[] = [];
  const send = (async (url: string, init?: RequestInit) => {
    const at = new URL(url);
    sent.push(`${init?.method ?? "GET"} ${at.pathname.replace("/rest/v1/", "")} ${at.searchParams.getAll("group_id").join()}${typeof init?.body === "string" ? ` ${init.body}` : ""}`);
    return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { sent, sb: createClient("https://db.example", "key", { auth: { persistSession: false }, global: { fetch: fetchHere(send, patience) } }) };
}
afterEach(() => vi.unstubAllGlobals());

describe("what the phone reads for itself", () => {
  it("is this group's, and only once the page has said which that is", async () => {
    const early = on("/g/early-code/games", 500);
    const asked = early.sb.from("rsvps").select("*");
    setTimeout(() => groupIs("early-code", HILLTOP), 10);
    await asked;
    expect(early.sent).toEqual([`GET rsvps eq.${HILLTOP}`]);
  });

  it("is nothing at all when the page never came", async () => {
    const { sent, sb } = on("/g/not-yours-code");
    const { data, error } = await sb.from("rsvps").select("*");
    expect([data, error?.code, sent]).toEqual([null, "GROUP_WALL", []]);
  });

  it("uses the group's own people, and saves its nights as its own", async () => {
    groupIs("hilltop-code", HILLTOP);
    const { sent, sb } = on("/g/hilltop-code");
    await sb.from("user_directory").select("player_name");
    await sb.from("rsvps").insert({ status: "yes" });
    for (const fn of ["save_game", "save_live_game_cas"]) await sb.rpc(fn, {});
    expect((await sb.rpc("brand_new_thing", {})).error?.code).toBe("GROUP_WALL");
    expect(sent).toEqual([
      `GET group_directory eq.${HILLTOP}`, `POST rsvps  {"status":"yes","group_id":"${HILLTOP}"}`,
      `POST rpc/save_game  {"p_group":"${HILLTOP}"}`, `POST rpc/save_live_game_cas  {"p_group":"${HILLTOP}"}`,
    ]);
  });

  it("leaves what's yours, not the group's, alone", async () => {
    groupIs("hilltop-code", HILLTOP);
    const { sent, sb } = on("/g/hilltop-code");
    await sb.from("notification_preferences").upsert({ user_id: "me" });
    await sb.rpc("register_web_push", { a: 1 });
    expect(sent.map((s) => s.split(" ").slice(0, 2).join(" "))).toEqual(["POST notification_preferences", "POST rpc/register_web_push"]);
  });

  it("keeps Toby's group to its own on every other page", async () => {
    const { sent, sb } = on("/stats");
    await sb.from("games").select("id");
    await sb.from("user_directory").select("player_name");
    await sb.rpc("save_game", { a: 1 });
    expect(sent).toEqual([`GET games eq.${GROUP_ONE}`, `GET group_directory eq.${GROUP_ONE}`, `POST rpc/save_game  {"a":1,"p_group":"${GROUP_ONE}"}`]);
  });

  it("leaves feedback and visits to the database, which knows whose app it is", async () => {
    const { sent, sb } = on("/admin/feedback");
    await sb.from("feedback").select("id");
    await sb.from("site_visits").select("id");
    expect(sent).toEqual(["GET feedback ", "GET site_visits "]);
  });

  it("finds your own login even if you're not in this group, but only yours", async () => {
    const { sent, sb } = on("/account");
    await sb.from("users").select("player_name").eq("email", "me@example.com").setHeader(...OWN_LOGIN);
    await sb.from("users").select("player_name").setHeader(...OWN_LOGIN);
    await sb.from("users").select("player_name").eq("email", "me@example.com");
    expect(sent).toEqual(["GET users ", `GET group_people eq.${GROUP_ONE}`, `GET group_people eq.${GROUP_ONE}`]);
  });
});

describe("a login's own reads on the server", () => {
  it("can't open another group's night by its id", async () => {
    const asked: string[] = [];
    const send = (async (url: string) => (asked.push(new URL(url).search), new Response("[]"))) as typeof fetch;
    const sb = createClient("https://db.example", "key", { auth: { persistSession: false }, global: { fetch: loginFetch(async () => GROUP_ONE, send) } });
    await sb.from("games").select("id").eq("id", "a-night-at-hilltop");
    expect(asked[0]).toContain(`group_id=eq.${GROUP_ONE}`);
  });
});
