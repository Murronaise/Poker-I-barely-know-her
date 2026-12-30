# Handoff: 28 December 2026, about 23:00 UTC (Claude Desktop, Opus 5.6, second account)

## The new design. Start here

- **What's being worked on:** a new look for the whole app, as a mock-up only. It lives outside this repo, in `../scenes`. **Read `../scenes/HANDOFF.md` first, then `../scenes/TO-DO.md`.**
- **State:** 12 of the 13 pages that had the old look are rebuilt and tested. The list has 61 done and 78 left. Nothing is half finished.
- **Waiting on Toby:** whether they're happy with Year story, Host tools and Me, and whether to start on How it works. Asked on 28 December, not answered yet.
- **Next steps:** part 3 of `../scenes/HANDOFF.md`, in order.
- **Saving tokens matters to Toby:** use the outside tools, and don't start helper agents without asking.
- **The live app hasn't changed since 24 December:** 2.12.223, `575f9a6`. No code is waiting to be merged or pushed. The next free version is 2.12.224. Commits after it are notes only and aren't pushed.
- **Uncommitted, left alone:** `AGENTS.md` (rewritten by `next dev`) and `.claude/launch.json`.
- **This repo is public:** keep player names, photos and private page links in `../scenes`, not here.
- Everything below is from 24 December and still true. It covers the live app and groups.

## Handoff from 24 December 2026, about 19:05 UTC

## Groups are live (24 December, 19:30 UTC)

- **Live is 2.12.223, `575f9a6`** on `main`, pushed on Toby's "Yes, go live". The first nine groups changes are on the live database. It holds one group, "Home game", with Toby as host.
- **Checked:** every main page and all nights signed out, money the same as before, all 15 photos, the timers, no errors, and what a host and a player can read. **Not checked:** anything logged in
  through the live site ("Your groups" on Me, saving the lock-in rule), a real phone, a real alert.
- **Waiting, each needs Toby's yes:** the tenth change (`20270108_groups_no_default`) from about 31 December, not on a game day; only then a start code for a first friendly group.
- **Before a second group joins:** decide whether the weekly backup Toby can open leaves out other groups' nights. Photo folders for each group too.
- **If something's wrong:** put the old site back in Vercel and leave the database alone. That only works while there's one group. See `docs/groups-go-live.md`.
- **Next free version: 2.12.224.** `groups` and `main` have the same code. `december-improvements` also has `5d84856`, which takes out code nothing used (30 December, all tests pass, nothing looks different). **It waits for Toby's "push it"** and needs a changelog entry. `parseClaim`, the chip count checker, was left in: it was never connected, and Toby hasn't said whether to connect it or delete it.
- Shown to Toby by another session, not built: a tutorial and full-screen pictures. Build from `main` once Toby says yes.

## Groups: rehearsing the go-live (24 December, test side only; since done, groups are live)

Toby's "Yes" to "Shall I plan and rehearse putting groups live, without changing anything live?" came through the Pickup session. It covers nothing more.
**Going live needs its own yes from Toby, and so does the tenth change a week later.**

- **The steps** are in `docs/groups-go-live.md` on the `groups` branch (`430a6a6`, not pushed). `supabase/checks/structure.sql` compares two databases.
- **Result:** all ten changes went on, off, on and off cleanly on `poker-groups-test`, in a transaction that cancels itself. No old name, amount or date changed. Today's
  site did the same 72 things after each of the nine, except saving the lock-in rule. The tenth stops an old site saving, as meant.
- **Left on the test project on purpose:** the `rehearsal` schema (scripts and tools; nobody signed out or in can read it). Drop it once groups are live.
- **Done with the key, 24 December evening:** the site ran against the real test database. Pages, live updates, settings and 233 outsider tries all fine; results are in
  `docs/groups-go-live.md` on `groups`. `.env.rehearsal` has been deleted, so another run needs Toby to put the key in again. Tools: `real-logins.mjs` (review folder) and
  `real1`, `real4`, `real5`, `real6`, `mend.mjs` (tools folder). In a test, name the group in the address (`/g/<code>/api/...`); otherwise you change the person's own group.
- **Next, waiting on Toby:** a yes to go live (nine database changes, then the push as 2.12.223). Not tried on the real database: a whole night through the pages, and voting.
- **Open for Toby:** should the weekly backup leave out other groups' nights? It covers every group and Toby can open it, which doesn't fit "No, only if invited".

## The WhatsApp pictures: 2.12.222, LIVE

Toby, 24 December: "Can we try comfyui for the images we post into whatsapp?", then "Build them". Live since about 15:23 UTC on Toby's
"Push it" (`d372609`). The next free version is 2.12.223. No database change. 2.12.222 also tells people about the payment name fix, which is already on the live database.

- **What changed:** the vote (`/api/share/poll-poster`), the vote link's preview (`/api/share/poll`), Winner Winner (`/api/share/game-poster/<id>`), results
  (`/api/share/game/<id>`) and the podium (`/api/share/podium/<year>`). Awards, rivalry, wrap and the other link previews are as they were.
- **How:** `src/lib/send-picture.tsx` and `src/lib/vote-picture.tsx`. The scenes are ready-made JPEGs in `src/lib/share-pictures/send-*`, with their fades
  already in, so the server only adds words and faces. In the drawing library an `undefined` style throws, so leave it out instead.
- **Speed on the live site:** 1 to 2 seconds each once the server is awake, 2 to 5 for the first.
- **Speed, on this computer:** the vote 4.5 s to 0.6 s, its preview 2.5 s to 0.35 s, the rest 0.5 to 0.7 s, about as before. The podium file is twice the size (1.4 MB).
- **Winner Winner grows** past 4:5 only when there are many winners or a long story of the night.
- The originals and scripts are in `../ui-pictures/whatsapp/` (players' photos in there: never commit them).
- **Not tried:** sending one from a real phone.
- The `groups` branch changed these routes too (group picture, currency, host names), so expect to merge by hand.
- The group screens are finished on the `groups` branch: see "Groups, step 6", below.

## What rivals have that we didn't: 2.12.221, LIVE

Toby, 24 December: "Work your way through all the things you mentioned including Others have these, but you passed on them / Only one to
not do is the light look." Live since about 11:50 UTC on 24 December, on Toby's "Yes, do both" (`8fbce7f`).

Both database changes are in: `20261227_blind_alerts.sql` and `20261228_night_photos.sql`. The 10 nights were identical before and after.


| Built | Where |
|---|---|
| Blinds called out loud (off by default) | `blind-voice.ts`, the sound box |
| Tournament antes and one top-up each | `tournament.ts`, `TournamentSheets.tsx` |
| Blinds alert, on the lock screen with what's next | `blind-alerts.ts`, `BlindAlertSwitch.tsx`, `/api/cron/blind-alerts` |
| Add an old night (hosts) | `old-night.ts`, `/api/admin/old-nights`, `EditNightSheet.tsx` with `game: null` |
| Pay each other instead (hosts, only a list to share) | `direct-payments.ts`, `PayEachOther.tsx` |
| Photos from the night (logged in only) | `night-photos.ts`, `NightPhotos.tsx`, `/api/games/[id]/photos` |
| A night with no signal (hosts) | `no-signal.ts`, `public/sw.js`, `live-game-store.ts` |

**No signal, how it works:** a host's phone keeps a copy of `/games/create` and one live table page (`/games/no-signal`), refreshed after six
hours and wiped at log out. The one table page stands in for any game, so `[id]/page.tsx` must keep reading the id from the address. The night is
saved in localStorage as well as sessionStorage, for 18 hours.

**Not done:** separate groups, and currencies with them (a group's own setting, so it belongs there). Languages: not started; the wording is in
several hundred files, so it wants a real group that needs one. A ticking clock on the lock screen needs the phone app and a real phone.
**Groups: step 2 is built on the test database, and step 1 is done except for one thing** (24 December, on Toby's "Yes, create it"). See "The test database", below.

## The test database (`poker-groups-test`)

A second, free Supabase project. Same structure as the live one, none of its data. **Check the project's name before every write.**

- **Compared with the live one on 24 December:** columns, constraints, indexes, functions, triggers, access rules, buckets and the rest all
  matched. Left out on purpose: the timers that call the live site, the keys, and the `pg_cron` and `pg_net` add-ons they use.
  It was built from the live database, not from `supabase/migrations`. The SQL is in the test project's own migration history.
- **Two made-up groups:** Riverside Cards (A) and Hilltop Poker (B), 3 nights each, all invented, `@example.com` logins with random passwords nobody
  has. Two different people are called Tom, Priya is in both, and Elin has left Riverside.
- **The `fixtures` schema** (test only, never copy it to the live one): `owns` says whose row is whose. `select * from fixtures.break_in('A')`
  tries to read, change and remove A's rows as people who shouldn't, and undoes it all. `fixtures.not_covered` lists tables with no test.
- **Since step 4 it doesn't get in** (see below). Before it: out of 21 tables, another group's host can read 19, change 10 and remove from 13. Another
  group's member can read 15, and somebody signed out 14. Members and signed-out people can't change or remove anything.
- **The `checks` schema** (test only too): `call checks.break_in()` tries every table and view as seven people, `checks.save_as()` tries saving nights and tables,
  `checks.cross_over()` tries rows that point at the other group's night. Each ends in an "error" whose text is the result, so nothing is kept.
  The four lines about Elin are right: she's left Riverside.
- **`.env.local` still points at the live database.** Moving it needs the test project's secret key, which Toby has to copy in.

## Groups, step 2: the groundwork (built, NOT on the live database)

On Toby's "Yes, start it", 24 December. `supabase/migrations/20261230_groups_groundwork.sql`, with its undo in `supabase/undo/`. It only adds:
`groups`, `group_members`, a `group_id` on 24 tables (it fills itself in with group one), and a `member_id` beside each player's name on 8.
Applying it needs Toby's yes, and there's no hurry: nothing uses it until step 3, so it's best put in just before.

- **Checked on the test database:** no data changed, every row got a group and a member, and hosts and players could still save, edit, vote and
  react as the site does now. Then Hilltop was split off, and the two Toms became two people. Also tried locally on awkward names
  (nicknames of nicknames, guests, capitals), with the undo.
- **`rebuild_members()`** works the members out from names. New rows get a group but no member, so run it again just before step 3. It
  refuses once there are two groups. Step 3 drops it.
- **Step 4 must remove the `group_id` default**, and add the rule that a child row's group matches its game's. The database already refuses to link a row
  to another group's member.
- **Money stays under the name used on the night.** Two nicknames for one person can owe separately for one game, so step 3 can't simply key
  payments on (game_id, member_id), as the plan says.
- Group one is called "Home game" for now. Toby can pick the name in step 5.
- Not done from the plan's step 2: `is_app_owner`. Logins can add their own `users` row, so it needs guarding first.
- The weekly backup now includes both new tables, and skips them until they exist.

## Groups, step 3: teaching the site (nearly done, on the `groups` branch only)

On Toby's "Yes, start it" and "Yes, carry on", 24 December. Work in `../wt-groups` (branch `groups`), so ordinary fixes can still ship from here.
**Nothing is pushed or live.**

- **Database, on the test one only, three changes that go on together, in this order, before any of this code ships:** `20261230_groups_groundwork`,
  `20261231_groups_site` (links names to members by itself, refuses anything that crosses groups, each group's own view of its people) and
  `20270101_groups_own_keys` (settings, alerts sent, nicknames and calendars are once per group). Between the last one and the new site going up, the live
  site can't save the lock-in rule. Each has an undo; run them newest first.
- **`src/lib/groups/wall.ts`** sits between the server's database client and the network: every read and write is kept to one group, and anything it doesn't
  know is refused. New tables, and database functions (they need a `p_group`), must be added there. **`who.ts`**: `requireMember()` / `requireHost()` start
  every server action. **`sendPushToUsers` needs the group's client**, so "everyone" means that group.
- **Moved:** payments (3), night photos, lock-in rule, lock in, call off, results, personal best, vote reminder, drop-outs, blinds alert, yearly calendar,
  one-tap answers, TV links and TVs. The shared cache is kept per group.
- **`src/lib/groups/ungrouped.test.ts` is the to-do list:** `NOT_MOVED_YET` (43) and `ONLY_GROUP_ONE` (22 files, mostly pages). They may only shrink.
  Add each moved action to `break-in.test.ts`.
- **Checked:** 1,744 tests, types, lint, a full build; all 25 main pages at phone width, a whole pretend night, photos, payments, blinds alerts and a TV on
  the private copy (pretend database); the database changes on the test database. **Not checked:** the new site against the real test database (needs its
  secret key, which only Toby may copy in), a real phone.
- **Addresses:** `/g/<code>/…` works for Home, Games, Stats, Leaderboards, Rivals, Players, a profile, the recaps, a night's
  results, polls and points nights. The short addresses are Toby's
  group. `page.ts` (`groupPage`) is the door: logged out goes to log in, anyone who isn't a member gets "not found", and a made-up code looks the same.
  A page is now `View.tsx` (takes `groupId`) with a small `page.tsx` for each address. `src/proxy.ts` sends `/g/<code>/api/…` to the ordinary action and
  drops any `x-poker-group` from outside.
- **In components, always use** `Link`, `useRouter` and `usePathname` from `src/lib/groups/nav.tsx`, and `askSite("/api/…")` from `ask-site.ts`. A test fails
  otherwise.
- **Everybody's own login is behind the wall as well** (`loginFetch` in `here.ts`): the phone's client, the server's `createSupabaseServerClient(groupId)`
  (Toby's group unless told otherwise) and the logged-out one in `src/lib/supabase.ts`. So a night can't be opened at another group's address.
- **Share pictures** (`/api/share/…`) are wrapped in `groupPicture` (`pictures.ts`): another group's are for its members only and never cached. Shared links
  are built with `siteAddress`. The pictures chat apps show for a link are still only Toby's group's.
- **The phone's own database reads** (`fetchHere`). Going from one group to another reloads the page, so nothing remembered in memory
  carries over. Since step 4, phones read the group's own list of people, so another group's pages can tell who you are.
- **Decided by Toby, 24 December:** he can't see inside other people's groups unless he's invited. The app's owner gets no way in, in the pages or in the
  database rules (step 4). Crash reports and backups are still his.
- **Decided by Toby, 24 December:** a new group's results are private (`groups.signed_out_can_view` false). Toby's own group stays open to signed-out visitors.
- **New night, the live table and the host pages** (`27c028f`, on Toby's "Yes, carry on", 24 December) work at `/g/<code>/…`. `hostPage(groupId, path)` in
  `page.ts` guards each one; `ownerPage` guards Who's about and Feedback, which are now for the app's owner only, so co-hosts no longer get them. Invites
  stays Toby's group only. A test fails if a host page has no guard. New players in other groups go through `/api/players/card`.
- **What a phone keeps is per group** (`src/lib/groups/kept.ts`, `keyHere()`): live tables, last night's set-up, counts, the no-signal copy. Use it for anything new
  that's kept. Toby's group's names haven't changed, so nothing on phones now is lost.
- **Fixed on the way:** with no signal, New night only listed people with a login. It now keeps everyone who's played.
- **Checked:** 1,764 tests, types, lint, build. On the private copy: every host page as another group's host, its player, Toby and nobody; a whole night, a TV and a
  no-signal night in the second group; the usual checks in Toby's. **Not checked:** the real test database with the site, live updates under the new rules, a real phone.
- **Left:** (1) step 7, now done, see its section; (2) photo folders per group; (3) taking the
  default off `group_id` and `p_group`. Leave `tv_screens` out: a waiting TV belongs to nobody. **Waits for new screens (designs first):** invites, sign-up, answering for
  someone with no login, scanning a TV when you host more than one group.

## Groups, step 4: the database's own rules (built, NOT on the live database)

On Toby's "Yes, start it", 24 December. `20270102_groups_doors.sql` and its undo; the site's half is on the `groups` branch (`3d9043d`). It goes on after the
other three, before any `groups` code ships.

- **The rules:** a group's members see it (or anyone, if it's open), its hosts change it, and players do their own things only in groups they're in. The
  live table and chip counts are for members only. Every row must have a group, except a waiting TV. The app's owner (`i_own_the_app()`, whoever
  made group one) has feedback, visits, job records and backups, and no way into another group.
- **`save_game` and `save_live_game_cas` take `p_group`**, and won't save over another group's night. Leaving it out means Toby's group.
- **Checked on the test database:** 1,106 tries as seven people, plus 441 from the older test: nobody got into the private group. In the open one, outsiders
  read what signed-out visitors can, and change nothing. **Checked locally:** on, off and on again; Toby's group can do the same 36 things each time, with the
  old site's save calls too. The undo refuses once there's a second group.
- **On the site:** `users` means the group's people. To read your own login wherever you are, add `.setHeader(...OWN_LOGIN)` (Account and Send feedback do).
  A new table that's the app's own goes in `THE_APPS_OWN` in `here.ts`.
- **What changes for a co-host in Toby's group:** they'd open Feedback and Who's about and find them empty. Hide those two pages from co-hosts in step 6.
- **Still to do from step 4:** take the default off `group_id` and `p_group`, once `ungrouped.test.ts` is empty. Photo folders per group. Player cards (photo
  and tagline) for other groups: the site still saves them to `players`, which is Toby's group's.
- **Not checked:** live updates arriving under the new rules (the pretend database doesn't send any), and the site against the real test database.

## Groups, step 5: each group's own settings (built, NOT on the live database, on the `groups` branch only)

On Toby's "Yes, start it", 24 December. `b999652`, then `e4e0fb1` on his "Build it". `20270103_groups_settings.sql` goes on
after the other four, before any `groups` code ships. It's on the test database only.

- **`src/lib/groups/settings.ts`** has them all: who holds the money, who pays for food, venue, currency (8), bank holidays (UK places or none), days, first and
  last weekends or every week, buy-in and blinds. Anything not chosen is what Toby's group has always had. Use `symbolHere()`, `bankerHere()`, `venueHere()` and so on,
  never "£" or "Toby". Tests fail otherwise.
- **How they get everywhere:** a page calls `drawForGroup(groupId)` first; an action gets them from `requireMember()`; a timer or calendar wraps its work in
  `withGroup()` (`now.ts`); the phone gets them from `GroupSettings.tsx`; the TV is sent the currency.
- **Checked:** 1,775 tests, types, lint, build. On the private copy, a second group in euros with a different money holder: 15 pages, a live table, watching and the TV, all
  without a flash of pounds. Toby's group is still in pounds, with a whole night and its payments right. **Not checked:** the real test database, a real phone.
- **The page:** `/admin/group` and `/g/<code>/admin/group` (`GroupSettingsForm.tsx`), from Admin, Tools. It saves through `/api/admin/group-settings`. Hosts and
  co-hosts can use it; only the main host sets who can look. Toby's group doesn't show that choice: its pages have no lock to turn.
- **Nights remember who held the money:** `games.banker` and `games.food_payer`. Empty means whoever the settings say. `save_group_settings()` writes the old name
  on every earlier night in the same step. The rules are in `night-money.ts`; `ledgersByBanker()` in `ledger.ts` keeps each person's debts apart. Never add two together.
- **Step 6 must mind this:** if the money holder leaves, or the host changes, who holds the money changes too. Write the names on the nights first, the same way.
- **Checked for the page:** 1,792 tests, types, lint, build. In a browser on the private copy at 412 and 320: every kind of control, mistakes, undo, saving, and the money changing
  hands with debts still open (Owed, Pay winners, Me, Home, profile, a night's page, Admin). On the test database: only that group's nights get names, another
  group's member is refused, editing a night keeps its name, and the undo works and refuses once there are names. **Not checked:** the site against the real test
  database, a real phone.
- **Left for later:** Account, sign-up and invites still say "Ask Toby" (step 6). Reminders and locking in for each group came in step 7.
  Bank holidays outside the UK. Currencies whose sign goes after the number.

## Groups, step 6: start, join, switch and leave (built, NOT on the live database, on the `groups` branch only)

On Toby's "Build them", 24 December. Finished at `a336fb2` on `groups` (not pushed, not merged). `20270104_groups_screens.sql` goes on after the other five,
before any `groups` code ships. It's on the test database only, with its undo in `supabase/undo/`. The designs are in `../ui-pictures/joining-groups/`.

- **Pages:** `/start`, `/join`, `/join/<code>`, `/groups`, `/admin/people`, `/admin/people/host`, `/admin/group/close`, `/admin/starters` (Toby only), and the same
  under `/g/<code>/`. Me is now per group too (`/g/<code>/account`). Screens in `src/components/groups/`, rules in `src/lib/groups/joining*.ts`, routes in
  `src/app/api/groups/`, pictures in `public/group-art/`. `/api/cron/closed-groups` clears a closed group after its week, nightly at 4am (`vercel.json`, once it ships).
- **Rules Toby was told about and hasn't objected to:** a name that has played before needs the host's yes, new names go straight in; the join page shows first names
  but no money; leaving keeps your nights and what you owe, and a host hands over first; the money only changes hands if the host says so; closing takes
  a week and can be undone; starting a group needs a code from Toby while it's being tried out.
- **Different from the designs:** starting asks for the start code and the host's own name. Co-hosts are changed on the existing Co-hosts page. There's no "remove somebody" yet.
- **Found and fixed on the way:** Stats broke in a group with no nights; a phone could take a minute to notice it had joined or been asked to host; a new group's
  card said "first and last weekend" when it should say "every week".
- **Checked:** 1,811 tests, types, lint, a build, and every screen in a browser at 412, 375 and 320 against pretend databases, plus the older group checks.
- **Not checked:** the site against the real test database (it needs that project's secret key, which only Toby copies in), a real phone, alerts, the Android scanner.
- **Joining it to `main`:** done the safe way round on 24 December: `main` (2.12.222) is now inside `groups` (`8d4dd52`). See step 9.

## Groups, step 7: jobs, alerts and calendars (built, NOT live, on the `groups` branch only)

On Toby's "Go for it", 24 December. Finished at `94aa53b` on `groups` (not pushed, not merged). `20270105_groups_calendars.sql` goes on seventh, after
`20270104_groups_screens.sql`. It's on the test database only, with its undo in `supabase/undo/`.

- **Jobs:** `src/lib/groups/every.ts` runs a job once per group with that group's own client, Toby's first. One failing doesn't stop the rest. Closed groups are skipped.
  Toby's failure alert has his own group's details, and only a count for others ("1 other group had a problem"). The outside webhook only ever gets Toby's group.
- **Alerts:** `src/lib/groups/alerts.ts` puts the group's address on links and keeps two groups' alerts from replacing each other. Only people in two or more groups see
  the group's name in the title. `alertHosts` in `admin-alert.ts` is for a group's own hosts; `alertAdmins` is still the app's owner.
- **Calendar:** `/api/calendar.ics` is the same open feed as ever for Toby's group. Other groups' members are sent to `/api/calendar/<key>.ics`, one each, which stops
  when they leave. The keys are secrets: they're left out of backups on purpose.
- **Backups** now include `groups` and `group_members`. The weekly file covers every group, for putting things back, so Toby could open it and see others' nights.
- **Tests:** `src/lib/groups/every.test.ts` runs the real jobs for two groups that share a member. Breaking the code on purpose six ways made it fail each time.
- **Checked:** 1,831 tests, types, lint, a build, the calendar at 412, 375 and 320, the three daily jobs as dry runs, the older group checks, and the test database's own
  break-in checks (same results as before: nobody gets in).
- **Not checked:** a real alert on a real phone, a real calendar app, the site against the real test database (needs its secret key, which only Toby copies in),
  the two database timers calling the site.
- **A false alarm, corrected in step 8:** `checks.cross_over()` says "DONE 9" for pointing a night at another group's player. It doesn't stick: the `link_member`
  trigger puts the right group's member back, and the (group_id, member_id) key would refuse it anyway.

## Groups, step 8: trying to break it (done on the test side, NOT live, on the `groups` branch only)

Toby, 24 December: "Start step 8". Commit `faaa9a0` on `groups`. Nothing pushed, merged or changed on the live database, and no real alerts sent.

- **An eighth database change**, on the test database, last in the order: `20270106_groups_photo_list.sql`, with its undo (undone and put back).
- **What gave way, now fixed:** (1) an invite link could log its holder in as somebody who's also in another group; (2) anybody could list every profile
  photo's file name, and those have players' names in them; (3) crash reports could carry another group's secret code; (4) the Visits page logged pages in other
  groups; (5) signing up for another group could set off Toby's name alert; (6) "Download my data" gave Toby's group's data whichever group it was asked from.
- **`src/lib/groups/every-door.test.ts`** reads the list of server addresses from the files. Each needs an attack or a written reason, so a new one fails until it
  has one. `pretend-db.ts` is the pretend database, shared with `every.test.ts`.
- **`call checks.sneak()`** (test database) does logins, photos, phones, codes and saving nights, and complains about any new table or function nothing tries.
- **Results:** every address refused signed-out people, another group's host and player, and somebody who's left; 534 tries at the built site's pages and pictures;
  165 and 1,106 tries at the database (the four lines about Elin are right). A closed group leaves only people's own logins.
- **Toby's group is unchanged:** there was no saved copy from before step 2, so the site from just before it (`98a74e8`) was built and compared on the same
  10 nights: 60 pages, 930 amounts, all the same. The only new words are "Your groups" on Me. The server takes the same time, to within 2 ms.
- **Checked:** 1,880 tests, types, lint, build, and the usual walk-throughs at 412.
- **Not checked:** the site against the real test database (needs its secret key), live table updates under the new rules, a real phone or TV, speed on a slow phone.
- **Still to do before another group is let in:** empty `NOT_MOVED_YET` and `ONLY_GROUP_ONE` in `ungrouped.test.ts` (invites, the sign-up name check, the TV page);
  take the defaults off `group_id` and `p_group`; places that say "Ask Toby"; removing somebody from a group; a host who disappears.
- **Side effect:** somebody in two groups who can't log in needs Forgot password, not an invite link.

## Groups, step 9: the jobs left before another group can join (built, NOT live, on the `groups` branch only)

Toby said "Yes, start them" on 24 December, for the test side only. Nothing's pushed or merged, and the live database is untouched.

- **Two more database changes**, on the test database, each with an undo (tried and rolled back):
  - `20270107_groups_people.sql`: goes on with the other eight, last in the order, before any `groups` code ships.
  - `20270108_groups_no_default.sql`: **goes on later, by itself**, about a week after the new site is live and before another group joins. It stops anything
    unlabelled landing in Toby's group. A phone with the old site still open would fail to save after it.
- **Invites** work at `/g/<code>/admin/invites`. In Toby's group a link can still open any player's own login, as before. In any other group it only opens
  logins a link made, never one somebody made with their own email, a host's, or one that's also in another group.
- **The TV's code** (`/tv/<cards>`): one group goes straight there, several get "Which group is this TV for?". Other groups' page is `/g/<code>/tv/<cards>`.
- **The sign-up name check** is only for Toby's group on purpose: anywhere else a name that's played waits for the host's yes.
- **Taking somebody out** (`remove_member`, People): nights and debts stay, no alert to them, and they can't come back under a new name with the same login.
  Not the host, yourself, or whoever holds the money. Only the host can take a co-host out.
- **A missing host** (`ask_for_host`, `stop_claim`, `take_over_group`): a co-host asks from Me (a player can if there's no co-host). The host has 14 days to tap
  "I'm still here", with a nudge about 3 days before. Otherwise the asker hosts, the old host becomes a co-host, and the money doesn't move. After an
  "I'm still here" nobody can ask again for 14 days. Not for Toby's group. The daily `closed-groups` job does it.
- **Rules I chose and told Toby about:** the 14 days, who can ask, no alert when taken out. No objection yet; he may change them.
- **`ungrouped.test.ts`:** `NOT_MOVED_YET` is gone. `ONLY_GROUP_ONE` now holds only what's on purpose, each with its reason.
- **Known limit:** answering a vote for somebody with no login works in Toby's group only. Somebody taken out could still come back with a brand new login, so
  the page suggests a new group link.
- **Checked:** 1,897 tests, types, lint, build; `break_in` (only its four expected lines), `sneak` (none), 534 tries at the built site, all refused; every new
  screen at 412 and 320; the usual walk-throughs; Toby's pages the same as before groups.
- **Not checked:** the site against the real test database, a real alert, phone or TV, and the two-week handover on a real clock (tested with a pretend one).
- **`main` is joined into `groups`** (`8d4dd52`, not pushed), on Toby's "Yes, join them". The five WhatsApp pictures draw for the group they're asked for
  (`votePicture(layout, groupId)`), so `groups` now goes into `main` with no clashes, unless `main` moves on. Checked again: 1,902 tests, types, lint, build, all five
  pictures for both pretend groups, 534 tries refused, the walk-throughs, and three before-and-after runs with the same 930 amounts.
  Run `sameas` and `newgroups` on fresh data, by themselves: other scripts change the shared pretend data and give false alarms.
- **Next, each needing Toby:** putting the database changes on the live one with a push (2.12.223), then a friendly group. Also open: photo
  folders per group, and whether the weekly backup should hold other groups' nights where Toby could open them.

## Found on the way: nobody could save a payment name (fixed)

Saving a Monzo or PayPal name on the Account page failed for everybody with "infinite recursion detected in policy for relation users". Nothing
leaked: it fails shut. The fix is `supabase/migrations/20261229_payment_names_save.sql`, tried on the test database: a player and a host can save their own, and
can't touch anyone else's, rename themselves or make themselves a host. **Applied to the live database on 24 December, on Toby's "Yes, fix it".** No new version of
the site is needed for it, but put it in the changelog with the next release.

**Never checked:** a real phone, a real alert arriving, or the voice heard for real.

## Two 5-hour sessions of building (started 24 December, 00:20)

Toby, 24 December: "Keep working on the app until we hit the 5 hour limit. I authorise you to build as needed. Don't push any changes
to live as I want to check what you've worked on before potentially pushing to live on the next 5 hour limit", then "make yourself a
task list to keep yourself busy over 2 5 hour sessions". So: build on `december-improvements`, **push nothing**, change nothing in the
live database, and leave pictures and a plain write-up for Toby to check.

**All live since 08:42 UTC on 24 December, on Toby's yes:** 2.12.216, 2.12.217 and 2.12.218 (`5d2f5f4`). The `points_nights` table was
added to the live database first.  Where the notes below say "not pushed" or "NOT APPLIED", that's done.

**2.12.219 (blinds that step up) is live too** (`d31796a`, on Toby's "Push it").

**2.12.220 (tournament nights) is live too** (`697aa99`, on Toby's "Yes, do both"). The database change went in first, and the 10
nights were identical before and after. What's built and checked: `docs/handoff/tournament/README.md`. No tournament has been
saved for real yet. 2.12.221 is described above. Branch `table-tools` is merged.

**Checked live:** eight pages open with no errors, and the 10 games are untouched. No points night has been saved for real yet.

- **2.12.216:** new chips on the graphs, the blind clock, night tickets and celebrations, and bigger page pictures.
- **2.12.217:** no database change in any of it.
  - The standings replay on The Rich List: `standings-replay.ts`, `StandingsReplay.tsx`.
  - Two new boards, so there are 17: Top of the League (`the-league`) and Meter's Running (`the-hourly`).
  - Table tools, all in `_live/`: shot clock, split the food, code to scan, bomb pots. Their sums are in `table-tools.ts`, with tests.
  - A miscount can be shared by who won most. The database doesn't keep which way was used, so the results say "shared out".
  - `MoreMenu.tsx` is now in groups and on every screen size. Side pots and Hand out chips left the computer's button row for it.
  - Logging in from the live game's page comes back to it.
  - `read-all.ts`: poll answers and payments are read a page at a time. The database returns 1,000 rows at most, and answers would have
    passed that during 2027. Use it for any new read that grows with every night.
  - Typed amounts are rounded to the penny, and Table Audit shows the average stack.
- **Checked:** 1,576 tests (24 December, 08:30), 25 pages at three sizes, and eight whole pretend nights saved right to the penny (rebuys, food, reloads and
  miscounts). The same player can't rebuy twice within 1.2 seconds: that's the double-tap guard, not a bug.
- **Not checked:** a real phone, scanning the code with a real camera, and iPhones.
- **Pictures for Toby:** `../ui-pictures/` 7 to 16 (real names, so keep them out of the project).

**Points nights (2.12.218), live since 24 December.** They live in their own table, `points_nights`
(`supabase/migrations/20261226_points_nights.sql`, applied 24 December), so no money screen can count one. Until it's
applied the app works as before and doesn't offer them. Order: apply the change, then push. Rules are in `points-night.ts`, storage in
`points-nights-db.ts`, the table in `_live/PointsBoard.tsx`, the night's page at `/games/points/<id>`. They count towards Top of the
League and Part of the Furniture; badges don't know about them. The `table-tools` branch has its own
"cash or tournament" picker, so join the two when it's merged (`useBlindScheduleTimer`'s `blindWords` is the same in both).
**Also in 2.12.218, none of it needing the database change:**
- What's New rewritten, and the host pages in plain words. Poll answers always save (`656b1f5`).
- Profiles for people who haven't played yet; hand-typed profile addresses are forgiving; room kept for the host's buttons.
- A night's page opens with who won (`wonWords` in `night-result.ts`). Payments says "Paid Toby", not "owes Toby", once it's paid.
- Stats has one Record nights group. The yearly recap and Rivals use the picture tiles (`StatTile`).
- When a night ends, `/games/<id>/tv` and the watch page name the winner (`use-night-result.ts`). That's the old TV page, which
  can still go once Share to TV is proven; the watch page part stays.
- Pay winners shows photos.
- Counting chips is one set of rows everywhere (`ChipRows.tsx`): the host's counter (now one player at a time), a player's own count,
  the host's check of it, and chips to hand out. All sit in `ToolSheet`, which can keep a strip along the bottom (`dock`).
- **Bug fixed:** a player's phone used the standard chip values until the host first counted somebody, so changed values gave wrong
  money. The table now sends the values from the start.
- A count the host has answered leaves their list at once, and one failed refresh no longer empties it.
- The seat draw is a round table on phones too. The live table's names and clock fit from 320 wide.
- The yearly story has a points nights slide.
- The watch page has a card for your own seat (`MySeat.tsx`), and on phones runs clock, seat, who's in, wire, side bets.
- **Who owes you** (`/admin/owed`, `who-owes.ts`, `OwedBoard.tsx`): every player's debts on one card, one tap to tick off all their
  nights, and a WhatsApp reminder with the host's payment link. Home's "Still to settle" and Admin's Money card open it. Merged names
  share a card, but each night is ticked under the name saved on it. It sends one "Results are in" alert at most.
- The weekly payment reminder opens Me when more than one night is owed; the host's vote reminder skips people who've said no to every
  date. Admin, Pay winners and Add a player are out of capitals.
- Side bets: the winner is one tap on a photo. Chip values are one line per chip, and the chip is the colour picker. Typing boxes are
  16px everywhere, because an iPhone zooms in on anything smaller. The new game page is in plain words.
- **All the server routes that take money, votes, invites and sign-ups were read through on 24 December.** The two reminder fixes
  above came out of it; nothing else did. `share/*`, `calendar.ics` and `tv/*` weren't read again.
- **Joining with `table-tools`** will clash in five files: `LiveGameBootstrap.tsx`, `useBlindScheduleTimer.ts`, `GameSummaryFooter.tsx`,
  `create/page.tsx` and `live-game-store.ts`. Likely more now that labels changed almost everywhere (below).
- **The unpushed commits were scanned for anything private** (24 December, 03:37): clean, and `origin/main` hasn't moved.
- A night's page: jobs left first (`AfterGameChecklist`), a story with faces, private notes below the results.
- Polls: a night's pop-up shows seats up to the number needed, and no longer offers a vote once the night's gone.
- `ChipMismatchSheet` only shares out the gap now; its old "Who's wrong?" half was never opened since the count-up replaced it.
- Me: one button pays everything you owe (the net), with the nights listed underneath. "Account" is "Me" wherever players read it.

**Points nights, added since:** slips can be undone (take a stack back, not playing after all), "Should be done around", and
`isPointsNightSaved` gives up after 6 seconds so a bad signal can't hold up a live game. Home, Games, Attendance, profiles and the
yearly recap count them as nights; money figures never do. A tie, the winner on the TV and the finish time are tested in a browser.


**Toby said on 24 December: work through both 5-hour sessions, don't stop to ask questions.** Save questions for the write-up.

**Second session (24 December, from 04:13), all in 2.12.218 and committed, no database change:**
- **Capitals are gone from small labels nearly everywhere.** Sentence case, 14px and up. On purpose they stay on: the main pages' big
  titles, the logo, the bottom tabs, the vote pages opened from a link (`rsvp`), the clock and the watch page's scoreboard, and share
  posters. The big sweep is in `9edabbe` and `53742f2`, so it can be undone without touching anything else.
- **WhatsApp previews:** every link has its own picture and words. `og.tsx` has the frame and `StatTiles` (numbers shrink to fit),
  `og-cards.tsx` the night and recap cards. A live game's preview gives no names or money, because that page needs a login.
- **Two phones on one live table** (`live-game-join.ts`, `ClashSheet.tsx`): keep both sets of changes, or pick when they clash.
- **Edit a past night** is a new sheet (`EditNightSheet.tsx`). Pay winners works with Monzo as well as PayPal.
- **Reads that must not guess:** `fetchEffectiveGamesOrThrow` and `fetchAliasMapOrThrow`. Use them where wrong data is worse than none
  (calendar feed, badge and personal best alerts, Admin's money). The ordinary ones fall back to old built-in nights.
- **Nothing kept on the phone may show in a page's first draw**, or React redraws it all: gate it with `useIsMounted()`. Home's banners
  use the page's own clock, which fixed Home flickering on New Year's Day.
- **`KeepSpace`** now also holds room on Games for the live banner, on Me and on profiles.
- **Bug fixed:** on a laptop, the live table's Events box was squeezed to nothing. The side column scrolls now.
- Level players on a leaderboard go in order of profit, not the alphabet.
- **Ending a night without signal:** it saves itself when the signal's back (`use-back-online.ts`), and the night's length stops at the
  first tap of End game, not when the save got through.
- **A night's Payments tab** only shows links to pay the winners to the host. Everyone else pays the host.
- The calendar feed no longer lists a played night twice, if it was locked in the old way.
- Home's main picture is in the page from the start (`SeasonRoom`, by the clock the page was made with). It was waiting for the code.
- What's New has one label per subject now: "Live table", "Payments", "Polls", "Home", "Design", "Calendar". Reuse those.
- **Checked against the raw data:** every player's figures on profiles, the leaderboard, 15 pairs on Rivals and the yearly review agree.
  On the live site (read only), every night balances to the penny and all the 2027 dates are there.
- **Built the way Vercel builds it** (plain `next build`, in a copy with its own `node_modules`), and the same checks pass on that.
  Losing signal, a slow and jumpy signal, voting and watching offline were all tried in a browser: nothing's lost.
- **Two security gaps closed, both live until this is pushed:** an after-login address like `/.//site` could lead to another website
  (`safe-next.ts`), and `AuthErrorTracker` showed whatever text was in the address as if it came from us.
- **Failures in plain words:** `plainError(err, fallback)` in `src/lib/plain-error.ts`. It shows a message only if it's a whole sentence
  (capital, full stop, no ": "), so write server messages for people that way. Never show `err.message` directly.
- **An update under an open page:** `stale-app.ts` and `error.tsx` fetch the new version by themselves, once there's signal.
- Pages that need a login come back to where you were going (`/login?message=login-required&next=…`).
- The app tells phones it's dark (`color-scheme`), so calendars and lists match.
- **Tried with 200 nights and 20 players:** still quick, every figure still agrees. Stats' pot chart now opens on the latest nights.
- **A review of the whole unpushed change** found three faults in the live table, all fixed (`ff7911b`): the end time kept from a tap on
  End game that ran into another phone, keyboard shortcuts working behind a pop-up, and the last player being taken off a points night.
- **Clock times come from `clockTime` ("9:05pm") and `dayAndTime` ("24 Dec, 7:30pm")** in `format.ts`, always by the clock here. Don't
  use `toLocaleTimeString`: on the server that's an hour out in summer. `formatStartTime` is for a saved "19:30:00".
- **Download my data** has points nights, with two extra columns if you've played any.
- **Sound (`sound-pack.ts`):** it starts again after an iPhone's call or lock screen, and sounds missed while it was off are dropped
  instead of all playing at the first tap. Tested with a pretend iPhone state, not on a real one.
- **Since 07:40, all committed:**
  - Merge names by tapping faces. Any size of phone photo works as a profile picture. Send feedback keeps what you'd typed.
  - `public/pictures/small`: lighter pictures for tiles and badges (`<Picture small>`). Run `corner-icons/small.py` after `export.py`.
  - `/privacy`, linked from Me: what the app keeps and who sees it. Each line was read off the database's rules, so **change the page
    if those change**. Initials are drawn in the app now; they used to send names to ui-avatars.com.
  - Deleting an account also clears its visits.
  - **A removal the database refuses isn't an error.** `makeSureGone` (`really-gone.ts`) looks again: use it after any delete.
  - **Coming back to the app after 5 minutes** brings the page and balances up to date (`use-come-back.ts`, `FreshOnReturn.tsx`).
    Nights kept in memory (`game-store.ts`) go out of date after a minute.
  - `loadAutoConfirmSettingsOrThrow`: the lock-in job stops if it can't read the rule. `fetchGameNote` returns "failed" if it can't.
  - **Deleting a night is for everyone or not at all.** The old per-phone hidden list (`pt:deletedGameIds`) is gone.
  - `makeSureLoggedIn` (`really-gone.ts`) is for removals of rows only logged-in people can read, where looking again can't tell.
    `discardLiveGame` uses it. Add a player no longer falls back to saving on the phone.
  - **Typed amounts go through `typedNumber` (`money.ts`)**, so "1,250" isn't £1.25. Number boxes on New game are `NumberBox.tsx`.
    A small blind of £0 is refused on New game and in the live table's settings.
  - Attendance's best day goes by players a night (`bestTurnoutDay`), needing three nights. `EmptyNote` takes links now.
  - Signing up with an email that's already used says so. Only read through: the test copy can't act it out.
- **Money reads that failed quietly:** `accountPlayerKeys` now throws, and a night's page reads payments strictly (two goes, then the
  "try again" page). Before, a failed read could tell somebody who owes money that they're all square.
- **An edit the database blocks isn't an error, it just changes nothing.** Add `.select()` and check a row came back. Payment details
  and undoing a merge do now.
- The code was searched for things an iPhone's browser lacks. Nothing turned up.
- `points_nights` was read against the live database: everything it relies on is there. It still hasn't been run anywhere.

**Testing at computer size:** Chrome freezes when a script photographs the live table at 1300 wide and double sharpness. The page
is fine in use (120 frames a second in real Chrome, and resizing works). Photograph it at normal sharpness (`deviceScaleFactor: 1`).

## Went live on 23 December: Share to TV (5.19, 2.12.214)

Toby said "Yes to all" on 23 December, to the database change, the push, and letting an idle TV sleep. The database change
(`20261223_tv_screens.sql`) went in at about 23:36 UTC and the push followed. How it works, and what was checked:
`docs/handoff/share-to-tv/README.md`.

- **No real TV has been tried yet.** Next is Toby opening the site's `/tv` address in BrowseHere on the TCL. Does it open, fill the
  screen, stay awake past 15 minutes, and connect? If it's blank, the browser's too old or blocked: a laptop and an HDMI cable
  shows the same page.
- A connected TV lets itself sleep after two hours with no game on, but never on a game night.
- To take it back out: put the site back to 2.12.213 first, then the undo at the end of that migration.
- The old TV page can go in the release after this one (the README says which files).

**The test kit** is in `C:\Users\rebel\AppData\Local\Temp\claude\a33364c10e9ce0ba\3ca598d3-1860-4af6-b683-2d64b9bbe955\scratchpad`,
with a copy of the scripts in `../share-to-tv-design/testing` in case that gets cleared. It has real names in it, so never move it
into the project. `A/rig/HOW.md` explains it. **Start the pretend database (`node backend.mjs`) before building:** the build reads
it. Then `node run.mjs "<worktree>" build`, then `start 3311`. `node C/play.mjs` plays a pretend night in 144 seconds at
http://127.0.0.1:4545/tv.

## Also in progress: tournament nights, in another session

- About half built, on branch `table-tools` in `../wt-table-tools`, from drawings Toby approved ("Build it"). It's all committed, and
  nothing's live. What's done and what's left: `docs/handoff/tournament/README.md` on that branch.
- **That session carries on by itself just after midnight on 24 December**, on the account it was started in. Ask Toby before
  picking it up anywhere else, or two sessions will be changing the same files.
- The TV doesn't know about tournaments, and Share to TV went live first, so tournament nights has to teach it. Merge `main` first:
  both change the live table. The next free version is 2.12.217.

## What to build next

Toby, 23 December: "let's just go ahead and build the missing features in the app we're currently making. Once I'm happy with
that we can rebuild it knowing exactly what we're building towards".

The lists are in `../poker-mobile` on this computer, because this project is public. They aren't committed there yet.

- **`FEATURE-GAPS.md`: start with this one.** The 23 things other apps have that this one didn't: who has each, how big it is,
  where it's got to, and which ones Toby has already passed on.
- **`APP-STORE-COMPARISON.md`:** the other apps, with their prices, ratings and complaints, and where this app is ahead.
- **`SEPARATE-GROUPS-PLAN.md`:** letting other poker groups in. On hold until the app is rebuilt for phones.

Live already: asking for a rebuy, side pots, chips to hand out, the forgotten-game alert and Share to TV. Being built:
tournament nights. **Next, as suggested to Toby:** a code to scan at the table to join, splitting the food bill, a shot clock, winnings
per hour, and replaying the standings night by night. Show Toby pictures before building anything with a new screen.

## Live state

- Live site: version 2.12.215, on `main` since 23 December (`c8537ac`), after Toby said yes to the push: new pictures for page
  tops, plain screens, empty lists and Home's seasons. No database change. Checked live, signed out: 14 addresses answer, all 17
  pictures load, and eight pages on a pretend phone have no errors. How it works: `docs/handoff/scenes/README.md`.
  The next free version is 2.12.216.
- Before that: version 2.12.214, pushed on 23 December at about 23:40 UTC, after Toby said "Yes to all".
- 2.12.213 has been on `main` since 23 December at about 22:00 UTC (`dc56dff`), from another session: asking for a rebuy
  from your own phone, side pots, chips to hand out, and an alert if a game was never ended. It comes with a database change,
  `20261224_rebuy_requests.sql`. Only the version number was checked from here.
- 2.12.212 went live the same day at 19:42 UTC (`87f512c`), after Toby said "Push it".
  It carries 2.12.210 and 2.12.211 too. No database change. Checked live, signed out: all 30 fixed pages answer, the timer
  addresses still refuse strangers, 11 pages on a pretend phone have no errors, missing pictures or jumping, the leaderboards
  slide to the middle, the next game is in Home's own page, and after 40 seconds only the festive lights still move.
- 2.12.209 went live the same day at 17:44 UTC (`f680f2e`), after Toby said "Push it".
  Two small fixes, no database change. A pop-up opened with a keyboard no longer gets a square green box round all of it
  (`globals.css` leaves anything with `tabindex="-1"` out of the focus ring). The rivals picture for sharing puts the
  leader's number first ("Toby leads 4–3", not "3–4"). Both checked live, signed out, and all 30 fixed pages answer.
- 2.12.208 went live the same day at 17:35 UTC (`93f4a46`), after Toby said "Push it".
  It carries the badges and awards (2.12.208), nights counted as nights (2.12.207) and a fix for missing pictures
  (under "What went live"). No database change. Checked live, signed out: all 30 fixed pages answer and all 76 pictures
  load. On a pretend phone, a player's badges and a badge's pop-up, the 2026 and Q2 awards, the night of 4 December
  and What's new look right with no page errors. The awards pictures for WhatsApp draw in about two seconds.
  Logged-in pages, and the badges at the end of a game, were only checked on the private copy.
- 2.12.204 to 2.12.206 (table looks, Hand Helper, new pictures and words) went live the same day at 15:38 UTC
  (`bd2780f`). The table looks, the Hand Helper and logged-in pages were only checked on the private copy.
- The page slides (2.12.203) went live the same day at 11:59 UTC (`7648f58`), after Toby
  tried the page slides on a real phone and said "Smooth, switch on". It gives the slides to everyone.
  Checked live on a pretend phone, signed out: all 30 fixed pages answer, a player slides in and opens
  at the top, Back slides it away and finds the same place, every tab slides the right way, and the
  menu keeps your place. With animations off, and on a computer, nothing slides. Logged-in pages were
  only checked on the private copy. No page crash was recorded that day.
- The 08:00 job ran on 23 December and added Thursday 25 March, Sunday 1 August and Monday
  29 November 2027 to the calendar, as expected.
- The database's timer was tried for real, with nothing waiting: the site took its key and answered
  "ok, 0 nights". No drop-out alert has been sent yet.
- On the morning of 23 December nobody had added an answer for anyone or made an invite link on
  the live site yet.
- `player_invites` can only be read or written by the server. The security report's "RLS enabled,
  no policy" note about it is on purpose.
- The live game played to the end was last checked for 2.12.197.

## Just gone live: 2.12.210, 2.12.211 and 2.12.212

- **2.12.211, leaderboards that slide, and ease of use** (5.18). The chosen leaderboard stays in the middle of the strip, the
  boards can be swiped, and changing board is instant (`src/app/leaderboards/Boards.tsx`, `src/components/EdgeFadeRow.tsx`).
  Plus the fixes from walking through the app as a player and as the host; the full list is in What's new.
- **2.12.212, speed** (3.4). Before and after figures, how it works and the rules that keep it quick:
  `docs/handoff/speed/README.md`. Home no longer jumps when you're logged in. It also gives the glow behind the money in "Your
  game" on Home its room back: it was cut off square.
- **2.12.210, the results picture for WhatsApp**, made in another session. It took 12 to 13 seconds on the live site and now
  takes 2 to 4, and looks the same. How: `docs/handoff/badges-awards/README.md`. Two older faults in it are left: with two
  winners the green light falls between them, and with seven or more the bottom card runs off the page.

**Checked on the private copy, all together:** 1,255 tests, types, lint (the 15 old warnings) and the build. The leaderboards
(28 checks), the live table as the host (13), the end-game box, a player's pages (19), a whole invite from the card to the
first vote, Home with the database failing, animations off, and what every page sends before its code arrives.
**Not checked:** a real phone, an iPhone, or logged-in pages on the live site.

## The new look (5.20): waiting for Toby to pick a direction

Toby, 23 December: "We want the app to have a clean polished look, consistent styling, good performance and attention
grabbing. Think outside of the box on this, I'm not restricting you on changes. What do you think would be best, not matter
how big the task is."

- **A working demo was sent to Toby.** The files, how they were made, the design rules and the five helpers' reports are in
  `new-look-demo`, beside this folder. Start with its `README.md`. **Never move it into this project:** the project is
  public, and the demo has players' portraits and results in it.
- **The idea:** the app opens on a film poster for whatever's happening (a quiet week, who's in, the game, the morning
  after), with the portraits as the cast. One set of lettering, one green, no boxes inside boxes.
- **Why:** the design count found 28 text sizes, 94 looks for a card, 76 for a button and 20 page headers on 23 pages.
- **Five steps**, each live on its own: Home for hosts only at first, then Players and leaderboards, Nights, the TV and shared
  pictures, and last the live table and taking out the old pages (old links must keep working).
- Don't build any of it until Toby says so.

## Badges and awards (5.17, 2.12.208)

From the designs Toby approved ("Build it"). 28 new pictures: the 21 achievement badges (eight with a better name) and the
seven yearly awards (Felt Collector is now Bust of the Year). A cabinet on each player's page, a pop-up for each badge,
belts and cups for the quarters and years won, and a proper awards poster for WhatsApp. Everything about it, with what was
checked: `docs/handoff/badges-awards/README.md`.

Live since 23 December, in time for the new year, when the 2026 awards and the last quarter's results get shared.
**Not checked:** a real phone, an iPhone, or WhatsApp itself.

It also fixes the share buttons. A result that had been corrected could still go out with the old numbers for up to a day,
and a slow signal made sharing fail.

## Table looks (5.11, 2.12.204)

Six felts, six card backs, and Christmas, Halloween and birthday tables, from the design Toby approved
("Build it all"). The host picks from "Table look" in the table's ••• menu. Rules, files and traps:
`docs/handoff/table-looks/README.md`.

It also fixes two things nobody asked for: the ••• menu was cut off when only a few people were
playing, and the top bar ran off the side on small tablets while a game was on.

**Checked on the private copy:** about 30 screens in nine looks for how easy they are to read; the table
at 19 widths; the picker and menu down to 320x568; a player's phone and the TV following (6 to 10
seconds); quick taps, a reload, the next game, an older game with no look, animations off, and only a
keyboard. **Not checked:** a real phone or a real TV. 31 December and 9 January are covered by
tests only, because the pretend login runs out before then.

## Hand Helper (5.15, 2.12.205)

Toby's list of 23 December, all four built: the best hand in order (a straight reads 9, 10, J, Q, K), cards
that aren't part of the hand face down until tapped, sliding your own cards or the table's into any
order, and no more 0%.

**Should it ever say 0%?** No. Nobody knows what the others hold, so almost every hand can still win. "0%"
only meant that none of the 4,000 pretend deals was won. It now says <1%, and >99% unless the river's
out and nothing beats you. The sums are right: within about a point of the exact answer in 14 cases.
The chance counts everyone still at the table, so it reads low until you tap − as people fold.

**Checked on the private copy:** all nine kinds of hand; sliding with a finger, a mouse and the arrow keys;
Undo after moving cards; covered cards; Hold'em; a player's own phone; 320, 360 and 412 wide; and
animations off. **Not checked:** a real finger on a real phone.

## New pictures and words (5.16, 2.12.206)

Toby handed over the choice: "Go with whatever you think looks best. If it doesn't quite fit the design language of
the app redo it". So: **glossy 3D pictures with a neon edge in each tile's own colour**, made with ComfyUI on Toby's
computer, and the new words agreed on 23 December. Live since 2.12.206.
How to make or change a picture, and every word: `docs/handoff/corner-icons/README.md`.

- **48 small files** in `public/pictures` (34 KB each on average). Three kinds show real numbers: chairs at the table (2 to
  10), stamps on a loyalty card (0 to 10), and stacks of chips for each day (`src/components/ChipRack.tsx`).
- **Every award's words are in one list,** `src/lib/award-list.ts`. (`src/lib/awards.ts` is the yearly awards night, a
  different thing.)
- **"Session" is now "night"** everywhere people read it, except the page name "Past Sessions" and being logged in.

**Checked on the private copy:** 1,582 words on Home, Stats, Past Sessions, a player, all 15 boards and the champions card,
at seven widths from 320 to 1440 with the longest text likely: all easy to read, none cut short. Also right with
animations switched off, and for players with one night or none. Looked at by eye at 320,
412, 768 and 1280. Tests, types, lint and the build pass. **Not checked:** a real phone, or an iPhone.

## Page slides (5.14, 2.12.202 and 2.12.203)

Pages slide on phones, in the "Slide over" style Toby picked. **On for everyone.** Rules, traps, what
was checked and how to turn it off: `docs/handoff/page-moves/README.md`.

## Drop-out alert (5.13, 2.12.200)

If someone pulls out of a locked-in night, Toby's told within a minute or two, and anyone who said
maybe is asked. Rules, wording and how it works: `docs/handoff/drop-out/README.md`. How to stop the
alerts in a hurry, or undo the lot, is at the end of
`supabase/migrations/20261222_drop_out_alerts.sql`. That change went into the live database on
22 December at 23:32, after Toby's "Yes, make it". The security report's "RLS enabled, no policy"
note about `night_changes` is on purpose.

**Checked:** 1,128 tests, lint and the build. The database change on a throwaway Postgres, with
stopping it in a hurry and undoing it. The whole thing on a private copy with pretend players,
phones and clock: votes, the timer, who's told and when, a phone that can't be reached, and the timer
stopping. Every new screen at 360, 375 and 412.

**Not checked:** a real phone, or a real alert. No maybe can be asked until players turn alerts on.

## Adding people's answers (5.10)

A host can mark anyone in, maybe or out on Polls, on the app or not. What it does, where the code
is and what was decided: `docs/handoff/answers/README.md`.

**Checked:** 1,031 tests, types, lint (15 old warnings, no errors), a build from a clean copy of
the commit, and 62 page views at 412px with nothing worse than 2.12.198. On the private copy:
who's allowed, someone voting while a host is answering for them (an out-of-date screen is
refused), no signal, quick taps, Undo, an invite opened with answers waiting, animations off, and
1280, 412, 375 and 320 wide. The database change was also run on a throwaway real Postgres: a
player can't fake "told Toby", voting makes the answer their own, and the undo works.

**Not checked:** a real phone, two hosts adding answers at the same moment, or a real answer added
on the live site.

If the column ever has to come out, put the site back to 2.12.198 first. The Yes and No buttons on
people's alerts write to it (`/api/rsvp/quick`).

## What went live

- **2.12.192** Players get the "Live game on" strip. The next game, with voting, is on every
  results page and the Me tab. "Are you sure?" boxes in the app's own style.
- **2.12.193** The new How It Works page, from the approved design
  (`docs/handoff/how-it-works-design.html`). Code: `src/app/how-it-works/`.
- **2.12.194** One slim row per player on the host's phone, "Who wins?", Hand of the Night.
- **2.12.195** Nothing under 12px, and one name for each page.
- **2.12.196** Nights before a bank holiday now follow Scotland's list, not England's.
- **2.12.197** The festive look, from the approved design. On from 1 December to 1 January
  by itself. It was checked on the private copy with a pretend 30 November and 2 January,
  animations off, and a game from the deal to the winner. Not tried on a real phone.
- **2.12.198** Personal invites and a proper welcome, from the approved design
  (`docs/handoff/invite/README.md`). More below.
- **2.12.199** Adding people's answers on Polls, from the approved design. The Tonight card on
  Admin now counts everyone who's in, not only people with alerts on.
- **2.12.200** The drop-out alert, from the approved design. More above.
- **2.12.201** Players and Leaderboards open at the top of their page on every phone.
- **2.12.202** Page slides, for hosts only at first. More above.
- **2.12.203** Page slides for everyone. Home and a night's page no longer jump on the way back.
- **2.12.204** Table looks, **2.12.205** the Hand Helper, **2.12.206** new pictures and words. More above.
- **2.12.207** Players, Rivals, Stats, Attendance and the shared pictures count nights, not games or sessions. "Game" stays
  for the thing you start, settle or delete.
- **2.12.208** Badges and awards. More above.
- **2.12.209** No green box round pop-ups, and the rivals picture's score the right way round.
- **2.12.210** the quicker results picture, **2.12.211** leaderboards that slide and an ease-of-use pass, **2.12.212** speed.
  More above.
- With 2.12.208, but not in What's new: the rule telling phones to keep a picture for a week also covered a picture that
  isn't there (on the live site only, not on the private copy). So one asked for in the few seconds while a new version
  goes live could have stayed missing for a week. Phones now check again after an hour, for `/pictures` and `/looks`
  (`next.config.ts`).

## How invites fit together (5.9 and 5.12)

- `/admin/invites`, or the button on a player's page, makes a link and opens WhatsApp with the
  message written (`src/components/admin/InviteList.tsx`, `src/components/invite/SendInvite.tsx`).
- `/in/<code>` is the face-down card. Turning it over calls `POST /api/invites/use`, which uses
  the link up and logs the phone in. Then `WelcomeStory.tsx`, then `WelcomeVote.tsx`.
- Players who come in this way have a made-up email address, which is never shown.
- The log-in page takes a pasted link or the whole message (`PasteLink.tsx`). It's the only way
  back into an iPhone's home-screen app, because a tapped link always opens Safari.
- `src/lib/keep-login.ts` and `/api/keep-login` stop iPhones forgetting the login. Safari only
  keeps a login saved by the page for seven days, so the server saves it again. The home-screen
  app starts with a copy of Safari's login, and the two used to log each other out, so the app
  gets a login of its own.

**Checked on the private copy:** the invite screens at 320 to 1280px, animations off, no signal,
a server fault, two taps at once, used, replaced, expired and made-up links, and hosts being
refused.

**Not checked:** a real iPhone or Android phone, and Supabase's real log-in service (the private
copy has a stand-in; their source code agrees with how it's used). The first real link is the
first true test, so it should go to someone who'll say if it goes wrong. Don't make a test player
on the live site.

## Waiting on Toby

- Which way to go with the new look, and whether everyone's happy with their portrait being shown big (the demo's README says why).
- Share to TV: opening the BrowseHere app on the TV, to see if the site opens and fills the screen, and whether the screensaver
  comes on after 15 minutes. It doesn't hold up the building.
- Trying the new pictures, the badges, the share buttons, the table looks and sliding cards in the Hand Helper on a real
  phone.
- Hearing from someone with an iPhone that the page slides look right. Nobody has tried one yet.
- Trying "Add answers" on a real phone, with a real answer.
- Sending the first real invite, to someone who'll say if it goes wrong. The Invites page lists
  who hasn't got a login yet.
- Six names on the live players list have never played (Another, Player A, Player F, Player G,
  Test, Tester). They sit behind a "more" button on Invites. Not deleted.
- Sundays 28 March and 29 August 2027 are before English bank holidays only. Toby's been
  told they stay in the calendar unless asked to remove them.
- A practice game on two phones before Friday 25 December: the End Game list, a player
  opening the Hand Helper, hold-and-slide with a real finger, "Who wins?", the slim rows and
  the recap on Toby's own phone. None of those have been tried on a real phone.
- Whether the "Tonight" host screen needs a real "not live yet" state, or should be a step
  in creating a game.

## Known gaps

- Voting before log-in was tried by logging in, not by signing up for a new account.
- Not tried on a real phone: the keyboard's Next button between players' boxes, and enlarged
  system text.

## Next steps

1. Ask Toby how Share to TV went on the real TV: the top of this page.
2. Then the next missing feature: "What to build next", above.
3. When the first invite has been used, ask Toby how it went. If it failed, start with
   `src/app/api/invites/use/route.ts` and the live site's error log.
4. If Toby picks the new look: start with Home, for hosts only at first ("The new look", above).
5. In the first days of January, `quarterly-wrap` alerts everyone about the last quarter's awards, if anyone has two nights
   and a profit. That's the first time the new awards go out, so ask Toby how they looked.
6. If someone finds the slides jerky, `docs/handoff/page-moves/README.md` says how to turn them off.

## Watch out

- **Page slides:** a part of a page that loads late near the top makes Back jump, and a new bar fixed to
  the screen slides with the page. The page-moves README says what to do about both.
- `useRemembered` starts a page from what it last showed. Never show an old figure for what people
  owe: keep its space, and hide it until it's been checked.
- **Answers a host adds** give someone who isn't on the app a login nobody's used yet. Anything
  that lists or counts "people on the app" has to leave those out (`src/lib/unused-logins.ts`).
- **Answers a host adds count towards locking a night in.** The live setting is 4 in, up to 14 days
  ahead, checked by the 08:00 (UTC) job, which then sends "Game on" to everyone with alerts on who
  hasn't said no. If nights in a weekend are level, the later one wins. On the morning of
  23 December, 25, 26 and 27 December had 2 in each, so two more on the same night would do it.
  Never add a pretend answer to the live calendar.
- **The poll poster is slow to draw** (about four seconds here, ten on the live site) and Polls draws it whenever a
  host opens the page. Don't redraw it on every change.
  `docs/handoff/badges-awards/README.md` says what makes them slow, and how the awards one was made quick.
- **The live site names its styles differently** from a `--webpack` build (`x2R3yq_shelf`, not `Shelf_shelf__…`), because
  Vercel runs plain `next build`. A check that looks for `[class*="Shelf_item"]` finds nothing there. Use `[class*="_item"]`.
- **Badge ids don't always match their names** (`centurion` is Silver Jubilee, `marathon-man` is Centurion). Never change
  an id: alerts and celebrations already sent are remembered by it.
- A second pop-up covers the first one's Undo. Give pop-ups about the same thing one `id`, and set
  `action` every time, or the old button stays.
- **A linked `node_modules` inside this folder breaks the build** ("reading 'length'", in
  `WasmHash`): the build tool can't follow the link on Windows. Make worktrees beside the folder
  (`../wt-<name>`, as `docs/HANDOFF.md` says), or remove the link when you're done with one. Three
  old links caused this. They were removed on 22 December, and a from-scratch
  `npx next build --webpack` here passed.
- **The night dated 31 December 2020 is right**, even though the next one is 1 March 2026. Toby
  confirmed it on 22 December. Don't change it or ask again. Its recap pages work, and nothing
  links to the empty years between.
- **Server code reaches `src/lib/supabase/client.ts`** (through `aliases-db.ts`), so nothing that
  file imports may use a React hook. Only the production build notices. That's why
  `src/lib/standalone.ts` is separate from `install-platform.ts`.
- Trying invites on the private copy opens WhatsApp for real. Block it in the test browser.
- **Festive look:** `PlayerAvatar` clips its photo with an inner span so the hat can overhang.
  A photo inside a clipping frame needs `festiveHat="none"` and its own `SantaHat` outside
  (see the profile). `HatRoom` adds space under a label, `OffSeason` hides a crown.
- **Nights before bank holidays** come from `src/lib/calendar-nights.ts` and
  `src/lib/bank-holidays.ts`. `src/lib/calendar-top-up.ts` only ever adds nights, and never
  one less than three days away. A cancelled night keeps its row, so it isn't added back.
- **Hand of the Night** is a `"hand"` line in the game's own log, so it needed no new table.
  Save only appears once the winner can't change. "Who wins?" only uses cards people have
  turned over, and only saves if the host taps Save.
- **Sliding cards:** `_live/SlideRow.tsx` hands over the new order only when the finger lifts. The Hand
  Helper sorts the cards before working anything out, so moving them never restarts the sums. Undo
  follows the card that went in last, not the space it went into.
- The Hand Helper's cards are only ever held in memory, by `LiveGameBoard` for the host and
  `LiveSpectatorBoard` for players. Never save or send them.
- The live table, its More menu and the watch screen all link to
  `/how-it-works#omaha-rules`, so that address must keep working.
- The page's `<main>` is its own layer, under the site's top bar. A tall sheet inside it
  gets its title and Close button covered, so attach sheets to `<body>` with
  `createPortal`. All the live table's pop-ups do now.
- `askToConfirm()` in `src/components/ConfirmDialog.tsx` replaces the browser's own pop-ups.
- The voting pop-up can't be seen with `next dev` (it starts everything twice). Use a
  production build.
- The top bar notes an open table once per visit (`shouldNoteTable`). Noting it again undoes
  the finished-game page's clean-up and brings "Live game on" back after the game has ended.
- Toby always recounts a player's chips; their number only counts once the two match.
- Don't call `clearLiveGameId()` to fix link problems: it wipes the phone's saved copy of
  the game.
- `AGENTS.md` shows as changed because `next dev` rewrites it, and `.claude/launch.json` is
  untracked. Leave both out of commits.
- `git worktree remove` can fail with "Filename too long". Remove the `node_modules` link
  first, and look at what's left before deleting anything.

## Leftover worktrees/branches

- `../wt-share-to-tv` (branch `share-to-tv`) is the TV work, still going. Keep it.
- `../wt-table-tools` (branch `table-tools`) is another session's, for tournament nights. Leave it alone unless Toby says to pick it up.
- `../wt-speed` (branch `speed-fixes`) is merged into `december-improvements` and can go. Remove its `node_modules` link first:
  it points at this folder's own. It shows one changed file, but only the line endings differ.
- `../wt-results-poster` (branch `quick-results-poster`) is merged and live, so it can go too, once its session is archived.
- Work is on `december-improvements`, but `main` has 2.12.213 and this branch doesn't. Merge `main` into it before the next
  release, then move local `main` up to it before pushing. `visual-round-2` is merged.
- The eight older worktrees under `.claude/worktrees/` were removed on 22 December with Toby's
  yes, and `node_modules` is intact. Their `claude/...` branches are kept, and all their commits
  are in `main`.
