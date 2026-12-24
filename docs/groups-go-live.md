# Putting groups live

**Steps 1 to 10 are done: live since 24 December 2026, 19:30 UTC, as 2.12.223, on Toby's yes.** Step 13 (the tenth change) is **not** on and needs its own yes, from about 31 December, not on a game day.

What was found on the day: the structure matched the rehearsal apart from the five expected differences, plus `col:calendar_links`, which is only how a function's name was printed
(run the same way, both are identical). 7 nights and £1,285 show, as before; 3 more are deleted ones. Still to try from step 11: "Your groups" on Me and saving the lock-in rule (both need Toby logged in),
and seeing `closed-groups` in Vercel. A copy of the data from just before is in `backups/` in the project folder, outside the repository.

Ten database changes: **nine go on together, before the new site. The tenth goes on by itself about a week after.** Today's site carries on throughout,
except that the host can't save the lock-in rule from change 3 until the new site is up.

## Before the day

1. **Pick a quiet time.** No game running, and not within a few hours of one. Look for a table that's running: `live_games` had one row, last touched
   23 December. If it's a leftover, leave it alone.
2. **Try the new site against the real test database** (needs the test project's secret key, see the end). This is the biggest thing not yet tested.
3. **Check `main` hasn't moved.** If it has, join it into `groups` and test again. Bring over the notes commits from `december-improvements`.
4. **Add the What's New entry and version** (2.12.223 is next) on `groups`, then all tests, types, lint and build.

## On the day

5. **Take a backup**: Toby presses Export in Admin and keeps the file. The last weekly one is from Sunday 20 December. Photos aren't in the button's file.
6. **Check what's there before starting:** run `supabase/checks/structure.sql` on live and keep the result.
7. **Put on the nine, one at a time, in this order.** Check the project's name before every one. Each goes on whole or not at all (tried: one that fails
   halfway leaves nothing behind). All nine took under half a second on the test database. **If one fails, stop.** Today's site still works; nothing needs undoing.

| # | Change | Check straight after | Today's site |
|---|---|---|---|
| 1 | `20261230_groups_groundwork` | One group; its owner is Toby; `game_players` with no `member_id` and not a guest: 0 | Same |
| 2 | `20261231_groups_site` | Same counts as after 1; `rebuild_members` is gone | Same |
| 3 | `20270101_groups_own_keys` | `app_settings` key is `(group_id, key)` | **Lock-in rule can't be saved** |
| 4 | `20270102_groups_doors` | Signed out: games, polls and players still load; `live_games` doesn't | Same |
| 5 | `20270103_groups_settings` | `games.banker` is there and empty | Same |
| 6 | `20270104_groups_screens` | Toby's group has a `join_code`; `start_codes` is empty | Same |
| 7 | `20270105_groups_calendars` | `calendar_links` is empty | Same |
| 8 | `20270106_groups_photo_list` | A player's photo still opens | Same |
| 9 | `20270107_groups_people` | `group_members.removed_user` is there | Same |

8. **Check the whole structure:** `structure.sql` on live against `rehearsal.snap` ('after nine') on the test project. **Expect exactly five differences:**
   `con:players` (each project's own photo address) and `fn:` `current_user_is_admin`, `touch_updated_at`, `touch_users_updated_at`,
   `touch_game_notes_updated_at` (spacing only). Anything else: stop and look.
9. **Check today's site by hand:** home, a night, Stats, Polls, Admin. Count nights and add up the money: the same as before step 7.
10. **Put the site out:** `groups` into `main`, push. Vercel takes a few minutes.
11. **Check the new site:** the same pages and totals; Me shows "Your groups"; save the lock-in rule; the timers (`drop-outs`, `blind-alerts`) still
    succeed in `cron.job_run_details`; the new daily `closed-groups` job is listed in Vercel. No errors in Admin.
12. **Leave it a week.** Give out no start codes: that keeps it at one group, and everything below can still be undone.

## About a week later (its own yes)

13. **Put on `20270108_groups_no_default`.** After it, a phone or tab still on the old site can't save anything: nights, votes, notes, payments. It gets an error;
    nothing is lost or put in the wrong place. Don't do it on a game day. Check: save the lock-in rule, and vote.
14. **Only then give out a start code** for the first friendly group.

## If something goes wrong

**First choice, always: put the old site back and leave the database alone.** In Vercel, roll back to the last deployment. The old site works with all nine changes on,
apart from the lock-in rule. **If change 13 is on, undo that one first,** or the old site can't save.

Taking the database back out is only for a fault in a change itself. Put the old site back first, then run `supabase/undo/`, **newest first**, stopping as soon as
the fault is gone. The new site doesn't work without the changes.

| Undo of | What's lost | Refuses if |
|---|---|---|
| 13 `no_default` | Nothing | |
| 9 `people` | Who was taken out (they could rejoin), and any host claims under way | |
| 8 `photo_list` | Nothing. Anybody can list photo file names again | |
| 7 `calendars` | Private calendar addresses stop working | |
| 6 `screens` | The group's join code, colour and badge | A code has been used, or somebody's asked to join, or a hand-over or closing is under way |
| 5 `settings` | Nothing | A night has a money holder or food payer written on it |
| 4 `doors` | Nothing. Rules go back to "is this an admin" | There's a second group |
| 3 `own_keys` | Nothing | Two groups have the same setting, alert, nickname or calendar |
| 2 `site` | Members stop keeping themselves up to date | |
| 1 `groundwork` | The group's name and all its settings, member list, co-hosts, left and joined dates | There's a second group |

**No undo touches a name, amount or date from before.**

**Step 14 is the point of no return.** Once there's a second group, don't put the old site back: its server reads skip the access rules and know nothing about groups,
so it would mix the two groups' nights together. The undos for 1 and 4 refuse too. From then on, faults are fixed forwards.

Afterwards the rules do the same job as today's but some have different names, and the list of changes still allows a "settings" entry. Both harmless.

## What was rehearsed (24 December, no secret key needed)

- The real files from `supabase/`, checked by fingerprint, run on `poker-groups-test` inside a transaction that cancels itself. The test database was left as it was.
- **"Before":** the second pretend group and any used codes were taken out inside that transaction, then all ten undos run. The result was compared with live's structure
  (read only): the only differences were names, spacing, whether a rule names signed-in people or leaves it to the check, the photo address, and the extra "settings" entry.
- On, off, on, off: every old column in 33 tables was identical after each of the ten steps, and the last "off" matched "before" exactly.
- **Today's site in between:** 72 things a host, player, the server and somebody signed out do, tried before and after every change. Only the lock-in rule changed until 13.
- **Live's data was looked at for trouble** (counts only): no blank, too long or repeated names, no loops in merged names, no logins without an account, and the first
  admin, who becomes the owner, is Toby.

**The new site on the real test database (24 December, evening, with the key):**

- Every main page of both groups opened as six people and signed out: 196 opens, no errors, no names or money shown to an outsider. Half came back within about 0.1 seconds.
- Live table: another member's phone followed three changes in 0.2 to 0.6 seconds. Another group's host and an ordinary player couldn't change it.
- Somebody signed out who listens in directly gets an empty "401" message when any table changes: no names, amounts or group. Somebody logged in from another group gets nothing.
- Settings saved by the host reached the database and showed on pages; the other group kept its own currency.
- 233 tries at the second group's `/api` doors by outsiders and an ordinary player: none got its data or changed it. A made-up `x-poker-group` header is thrown away; only the address counts.

**Not rehearsed:** creating, finishing and settling a night through the pages on the real database, voting there, real alerts, real timers, a real phone, and Vercel's own roll back.

To run it again: `rehearsal` on the test project has the scripts and tools (`rehearsal.go()`, `rehearsal.between()`; always inside a `do` block that raises an
exception). If a file changes, upload it again first. Drop that schema when groups are live.

## The key for "Before the day", step 2

Toby copies the test project's secret key into `wt-groups/.env.rehearsal` (ignored by git, already filled in apart from the last line). Never into chat. The start script
reads only that file, refuses any project but the test one, and sends no alerts. Delete the file afterwards.
