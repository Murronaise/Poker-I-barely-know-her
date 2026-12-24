// Lists that are only allowed to get shorter.
//
// Every server file that still sees all the groups at once is named here. New
// code can't join: it should start with requireMember() or requireHost(). As
// each file moves over, its name has to come off, or this fails too.
//
// NOT_MOVED_YET and ONLY_GROUP_ONE must be empty before another group is let in.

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
  "app/api/client-error/route.ts",
  "app/api/cron/visit-cleanup/route.ts",
  "app/api/cron/weekly-backup/route.ts",
  "app/api/keep-login/route.ts",
  "app/api/push/test/route.ts",
  "app/api/track-visit/route.ts",
  "app/api/tv/[id]/route.ts",
  "app/api/tv/screen/route.ts",
  "app/api/tv/screens/route.ts",
  "lib/admin-alert.ts",
  "lib/auth.ts",
  "lib/cron-run.ts",
  "lib/groups/page.ts",
  "lib/groups/service.ts",
  "lib/groups/who.ts",
  "lib/push.ts",
  "lib/rsvp-action-token.ts",
  "lib/tv-screens.ts",
  "lib/tv-token.ts",
  "lib/web-push.ts",
];

const NOT_MOVED_YET = [
  "app/admin/attendance/page.tsx",
  "app/admin/auto-confirm/page.tsx",
  "app/admin/feedback/page.tsx",
  "app/admin/invites/page.tsx",
  "app/admin/live-games/page.tsx",
  "app/admin/merge/page.tsx",
  "app/admin/owed/page.tsx",
  "app/admin/page.tsx",
  "app/admin/payouts/page.tsx",
  "app/admin/restore/page.tsx",
  "app/admin/roles/page.tsx",
  "app/admin/test-games/page.tsx",
  "app/admin/visits/page.tsx",
  "app/api/admin/answers/route.ts",
  "app/api/admin/export/route.ts",
  "app/api/admin/feedback/route.ts",
  "app/api/admin/invites/route.ts",
  "app/api/admin/old-nights/route.ts",
  "app/api/admin/roles/route.ts",
  "app/api/calendar.ics/route.ts",
  "app/api/cron/blind-alerts/route.ts",
  "app/api/cron/drop-outs/route.ts",
  "app/api/cron/poll-housekeeping/route.ts",
  "app/api/cron/quarterly-wrap/route.ts",
  "app/api/cron/settlement-reminders/route.ts",
  "app/api/feedback/route.ts",
  "app/api/invites/use/route.ts",
  "app/api/players/tagline/route.ts",
  "app/api/signup/check-existing-player/route.ts",
  "app/games/create/layout.tsx",
  "app/games/create/page.tsx",
  "app/players/new/layout.tsx",
  "app/tv/[code]/page.tsx",
  "components/admin/AdminHomeCards.tsx",
  "lib/admin-alerts-status.ts",
  "lib/auto-confirm-settings.ts",
  "lib/delete-account.ts",
  "lib/game-day-reminders.ts",
  "lib/invite-page-data.ts",
  "lib/live-games-db.ts",
  "lib/poll-og-data.ts",
  "lib/rsvp-reminders.ts",
];

/** These still show Toby's group whichever address they're opened at. */
const ONLY_GROUP_ONE = [
  "app/admin/attendance/page.tsx",
  "app/admin/merge/page.tsx",
  "app/admin/owed/page.tsx",
  "app/admin/payouts/page.tsx",
  "app/admin/roles/page.tsx",
  "app/admin/visits/page.tsx",
  "app/api/admin/invites/route.ts",
  "app/in/[code]/page.tsx",
  "lib/app-people.ts",
  "lib/invite-page-data.ts",
  // What it is unless it's told another.
  "lib/supabase/server.ts",
];

/** The short addresses are Toby's group's own. Each has a twin under app/g/[code] for everyone else. */
const SHORT_ADDRESSES = [
  "app/games/history/[id]/page.tsx",
  "app/games/page.tsx",
  "app/games/points/[id]/page.tsx",
  "app/games/poll/page.tsx",
  "app/leaderboards/page.tsx",
  "app/page.tsx",
  "app/players/page.tsx",
  "app/profile/[player]/page.tsx",
  "app/recap/[year]/[quarter]/page.tsx",
  "app/recap/[year]/page.tsx",
  "app/recap/[year]/story/page.tsx",
  "app/rivals/page.tsx",
  "app/stats/page.tsx",
];

const src = join(__dirname, "../..");
const files = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ name: relative(src, join(src, f)).split(sep).join("/"), text: readFileSync(join(src, f), "utf8") }));

it("nothing new sees every group at once", () => {
  const seesAll = files.filter((f) => f.name !== "lib/supabase/service.ts" && /createSupabaseServiceClient|SUPABASE_SERVICE_ROLE_KEY|\bisAdminDb\b/.test(f.text)).map((f) => f.name).sort();
  expect(seesAll).toEqual([...FOR_THE_WHOLE_APP, ...NOT_MOVED_YET].sort());
});

it("nothing new is fixed to the first group", () => {
  expect(files.filter((f) => !f.name.startsWith("lib/groups/") && f.text.includes("GROUP_ONE")).map((f) => f.name).sort()).toEqual([...ONLY_GROUP_ONE, ...SHORT_ADDRESSES].sort());
});

/** Tables that are about the app or a person's own phone, never one group. */
const NOT_A_GROUPS = ["cron_runs", "feedback", "groups", "site_visits"];

it("the wall knows about every table the site uses", () => {
  const used = new Set(files.flatMap((f) => [...f.text.matchAll(/(?:\.from\(|TABLE\w* = )"([a-z_]+)"/g)].map((m) => m[1])));
  const unknown = [...used].filter((t) => !GROUP_TABLES.has(t) && !(t in PEOPLE_VIEWS) && !NOT_A_GROUPS.includes(t) && t !== "avatars");
  expect(unknown).toEqual([]);
});

it("every page under a group's address checks who's asking", () => {
  const pages = files.filter((f) => f.name.startsWith("app/g/[code]/") && f.name.endsWith("page.tsx"));
  expect(pages.map((f) => f.name.replace("g/[code]/", "")).sort()).toEqual([...SHORT_ADDRESSES].sort());
  for (const f of pages) expect(f.text, f.name).toContain("await groupPage((await params).code);");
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
