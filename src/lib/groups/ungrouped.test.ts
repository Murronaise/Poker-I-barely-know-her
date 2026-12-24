// Lists that are only allowed to get shorter.
//
// Every server file that still sees all the groups at once is named here. New
// code can't join: it should start with requireMember() or requireHost(). As
// each file moves over, its name has to come off, or this fails too.
//
// Everything has moved over. What's left on a list is there on purpose, with the reason.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { expect, it } from "vitest";
import { GROUP_TABLES, PEOPLE_VIEWS } from "./wall";

/**
 * These aren't about any one group, or (a TV's own key, someone's own phone)
 * are reached by a secret that already says which one.
 */
const FOR_THE_WHOLE_APP = [
  "app/api/account/delete/route.ts",
  "app/api/admin/answers/route.ts", // walled, but for making a login in Toby's group
  "app/api/admin/invites/route.ts", // has to know about logins, and is told which group (invites.test.ts)
  "app/api/client-error/route.ts",
  // The timers' keys are the app's. What they set off is done a group at a time.
  "app/api/cron/blind-alerts/route.ts",
  "app/api/cron/drop-outs/route.ts",
  "app/api/cron/visit-cleanup/route.ts",
  "app/api/cron/weekly-backup/route.ts",
  "app/api/feedback/route.ts",
  "app/api/invites/use/route.ts", // the link's own code says whose it is
  "app/api/keep-login/route.ts",
  "app/api/push/test/route.ts",
  "app/api/track-visit/route.ts",
  "app/api/tv/[id]/route.ts",
  "app/api/tv/screen/route.ts",
  "app/api/tv/screens/route.ts",
  "lib/admin-alert.ts",
  "lib/auth.ts",
  "lib/cron-run.ts",
  "lib/delete-account.ts", // your login, wherever you play
  "lib/groups/alerts.ts", // whether somebody's in more than one
  "lib/groups/calendar-link.ts", // the address says whose it is
  "lib/groups/every.ts", // the list of groups, for the timed jobs
  "lib/groups/joining-db.ts", // before you're in a group, and which ones you're in
  "lib/groups/page.ts",
  "lib/groups/roles.ts",
  "lib/groups/service.ts",
  "lib/groups/who.ts",
  "lib/invite-page-data.ts", // the link's own code says whose it is
  "lib/live-games-db.ts", // on the phone, as whoever's holding it
  "lib/push.ts",
  "lib/rsvp-action-token.ts",
  "lib/tv-screens.ts",
  "lib/tv-token.ts",
  "lib/web-push.ts",
];

/** These treat Toby's group differently, or are only for it. */
const ONLY_GROUP_ONE = [
  // Only his group can answer for somebody with no login: names can only be used once across the app.
  "app/api/admin/answers/route.ts",
  "app/api/admin/invites/route.ts", // the message names any other group
  // Anywhere else, a name that's played before waits for the host's yes.
  "app/api/signup/check-existing-player/route.ts",
  "app/in/[code]/page.tsx", // the welcome story, and what's shown for a link we never made
  "lib/invites.ts", // Toby can send his players a way back in to any login. Other hosts only to ones a link made.
  // What it is unless it's told another.
  "lib/supabase/server.ts",
];

/** The short addresses are Toby's group's own. Each has a twin under app/g/[code] for everyone else. */
const SHORT_ADDRESSES = [
  "app/admin/attendance/page.tsx",
  "app/admin/auto-confirm/page.tsx",
  "app/admin/group/close/page.tsx",
  "app/admin/group/page.tsx",
  "app/admin/invites/page.tsx",
  "app/admin/live-games/page.tsx",
  "app/admin/merge/page.tsx",
  "app/admin/owed/page.tsx",
  "app/admin/page.tsx",
  "app/admin/payouts/page.tsx",
  "app/admin/people/host/page.tsx",
  "app/admin/people/page.tsx",
  "app/admin/restore/page.tsx",
  "app/admin/roles/page.tsx",
  "app/admin/test-games/page.tsx",
  "app/games/create/page.tsx",
  "app/games/history/[id]/page.tsx",
  "app/games/page.tsx",
  "app/games/points/[id]/page.tsx",
  "app/games/poll/page.tsx",
  "app/leaderboards/page.tsx",
  "app/page.tsx",
  "app/players/new/page.tsx",
  "app/players/page.tsx",
  "app/profile/[player]/page.tsx",
  "app/recap/[year]/[quarter]/page.tsx",
  "app/recap/[year]/page.tsx",
  "app/recap/[year]/story/page.tsx",
  "app/rivals/page.tsx",
  "app/stats/page.tsx",
];

/** Nothing's asked for until they're on the phone, which goes by the address. They have twins too. */
const ASK_ON_THE_PHONE = ["app/account/page.tsx", "app/games/[id]/page.tsx", "app/games/[id]/watch/page.tsx"];

/** What Toby's group has that isn't its own: the card store, the owner, today's way of being a co-host, and being open to look at. */
const TOBYS_OWN_WAY = ["app/admin/View.tsx", "app/admin/group/close/View.tsx", "app/admin/people/View.tsx", "app/admin/group/View.tsx", "app/admin/visits/page.tsx", "app/api/admin/group-settings/route.ts", "app/api/cron/settlement-reminders/route.ts", "app/api/players/card/route.ts", "app/api/players/tagline/route.ts", "app/rsvp/[token]/page.tsx"];

const src = join(__dirname, "../..");
const files = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ name: relative(src, join(src, f)).split(sep).join("/"), text: readFileSync(join(src, f), "utf8") }));

it("nothing new sees every group at once", () => {
  const seesAll = files.filter((f) => f.name !== "lib/supabase/service.ts" && /createSupabaseServiceClient|SUPABASE_SERVICE_ROLE_KEY|\bisAdminDb\b/.test(f.text)).map((f) => f.name).sort();
  expect(seesAll).toEqual([...FOR_THE_WHOLE_APP].sort());
});

it("nothing new is fixed to the first group", () => {
  expect(files.filter((f) => !f.name.startsWith("lib/groups/") && f.text.includes("GROUP_ONE")).map((f) => f.name).sort()).toEqual([...ONLY_GROUP_ONE, ...TOBYS_OWN_WAY, ...SHORT_ADDRESSES].sort());
});

/** Tables that are about the app or a person's own phone, never one group. */
const NOT_A_GROUPS = ["cron_runs", "feedback", "groups", "site_visits", "start_codes"];

it("the wall knows about every table the site uses", () => {
  const used = new Set(files.flatMap((f) => [...f.text.matchAll(/(?:\.from\(|TABLE\w* = )"([a-z_]+)"/g)].map((m) => m[1])));
  const unknown = [...used].filter((t) => !GROUP_TABLES.has(t) && !(t in PEOPLE_VIEWS) && !Object.values(PEOPLE_VIEWS).includes(t) && !NOT_A_GROUPS.includes(t) && t !== "avatars");
  expect(unknown).toEqual([]);
});

it("every page under a group's address checks who's asking", () => {
  const pages = files.filter((f) => f.name.startsWith("app/g/[code]/") && f.name.endsWith("page.tsx"));
  expect(pages.map((f) => f.name.replace("g/[code]/", "")).sort()).toEqual([...SHORT_ADDRESSES, ...ASK_ON_THE_PHONE, "app/tv/[cards]/page.tsx"].sort());
  for (const f of pages) expect(f.text, f.name).toContain("await groupPage((await params).code);");
});

it("every page's money, names and nights are its group's", () => {
  const views = files.filter((f) => /^app\/(?!g\/|in\/).*View\.tsx$/.test(f.name) && !f.text.includes('"use client"'));
  expect(views.length).toBeGreaterThan(20);
  for (const f of views) expect(f.text, f.name).toContain("await drawForGroup(groupId);");
});

it("nothing's fixed to whichever group came first", () => {
  // Worked out as a file loads, so it'd never change.
  const early = /^(?:export )?const \w+(?::[^=\n]+)? = (?!.*=>)[^\n]*\b(?:symbolHere|bankerHere|foodPayerHere|hostHere|venueHere|settingsHere|formatMoney\w*|formatCurrency)\(/m;
  expect(files.filter((f) => early.test(f.text)).map((f) => f.name)).toEqual([]);
  // The sign and the names come from the settings.
  const fixed = files.filter((f) => !/changelog|how-it-works|test-nights|lib\/groups\/settings|games-db|game-poster-data/.test(f.name))
    .filter((f) => f.text.split("\n").some((l) => /^[^/*]*["`>][^"`]*(£|Toby's House)/.test(l) && !/^\s*(\/\/|\*|\{?\/\*)/.test(l) && !/\/\/.*£/.test(l)));
  expect(fixed.map((f) => f.name)).toEqual([]);
});

it("every host page checks it's a host, whichever address it's opened at", () => {
  const pages = files.filter((f) => /^app\/(admin\/|games\/create\/page|players\/new\/page)/.test(f.name) && /(View|page)\.tsx$/.test(f.name));
  expect(pages.length).toBeGreaterThan(20);
  for (const f of pages) {
    const has = (name: string) => files.find((x) => x.name === name)?.text ?? "";
    const all = f.text + (f.text.includes('from "./View"') ? has(f.name.replace("page.tsx", "View.tsx")) : "");
    expect(all, f.name).toMatch(/await (hostPage|ownerPage)\(/);
  }
  for (const f of ["app/g/[code]/games/create/page.tsx", "app/g/[code]/players/new/page.tsx"]) expect(files.find((x) => x.name === f)?.text).toContain("await hostPage(group.id");
});

it("links and actions stay in the group you're in", () => {
  const wrong = files.filter((f) => !f.name.startsWith("lib/groups/") && !f.name.startsWith("app/api/"))
    .filter((f) => /from "next\/link"|import \{[^}]*\b(useRouter|usePathname)\b[^}]*\} from "next\/navigation"|(?<![\w.])fetch\([`"]\/api\//.test(f.text));
  expect(wrong.map((f) => f.name)).toEqual([]);
});

it("every picture that's shared goes through the group's door", () => {
  const pictures = files.filter((f) => /^app\/api\/share\/.*route\.tsx$/.test(f.name));
  expect(pictures.length).toBeGreaterThan(7);
  for (const f of pictures) expect(f.text, f.name).toContain("export const GET = groupPicture(");
});
