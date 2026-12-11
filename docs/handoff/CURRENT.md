# Where things stand

> **Update 11 Dec 2026, evening (first account, Opus 5.5):** v2.11.0 is LIVE (be229f8, checks green).
> - Shipped: A1 photo lockdown, A8 hardening (DB parts), B1 all-or-nothing save (`save_game` RPC), B2 London-time dates and Edit date picker, A2 app side (read-only name box).
> - Applied to production with Toby's OK: `20261211_storage_lockdown.sql`, `20261211_hardening_batch.sql` and `save_game_rpc.sql`.
> - **NOT applied:** `20261211_lock_player_names.sql` (A2, reworked to Toby's choice "lock only taken names"; unclaimed roster names stay open). Ask Toby before applying it.
> - Branches merged: `fix/money-save` and `wip/sec-db`. Worktrees `../wt-money-save` and `../wt-sec-db` can be removed.
> - Not done from the table below: B3 and B10, plus the drafts `wip/sec-app`, `wip/money-flow`, `wip/bugs`, `wip/perf` and `wip/housekeeping` (all still unreviewed).
> - Untested, because they need Toby's login: saving a game via the RPC, the Edit date picker, and the read-only name box.
> - Supabase `apply_migration` prompts Toby on screen and expires after 10 minutes. Apply only while he's present, and do it yourself: helpers won't accept relayed approval.


**When / who:** 11 Dec 2026, ~18:10, Claude Opus 5.5 on Toby's SECOND account, stopped at 97% usage.

## Live state
- Live: v2.10.2 (unchanged). origin/main = 08c6299; local main is 1 docs commit ahead (not pushed).
- No database changes were made this session. Supabase connector now works on this account too.

## What happened
1. Full app review (7 specialist reviews + merge). Toby approved the whole list.
   - The list (tick boxes, plain English): `docs/site-review-2026-12-11.md` (also a Claude Doc on the 2nd account).
   - Specialist reports with file:line evidence: `docs/review-2026-12-11/*.md`.
   - Helper brief used for building: `docs/review-2026-12-11/BUILD-BRIEF.md` (adapt paths: it was written for a Linux sandbox).
2. Building started with 7 helpers, then STOPPED at the usage limit. Their unfinished work is saved as
   branches in this repo, **all UNREVIEWED and UNTESTED (WIP)**. Treat as drafts: review the diff
   against the item in the list, finish, run checks, then merge.

| Branch | Items | State |
|---|---|---|
| wip/sec-db | A1 photo storage, A2 name lock, A8 DB | 1 migration file only (107 lines); app changes not started |
| wip/sec-app | A5 reset-password, A6 email out, A7 headers+noindex, A8 code | 25 files, probably near done |
| wip/money-save | B1 atomic save, B2 dates, B10, B3 quick | NOTHING saved; start again |
| wip/money-flow | B4 tick history, B7 load errors, B8 deleted games | 18 files |
| wip/bugs | C1 one night/weekend, C3, C4, C5 | 13 files; was wiring reminders when stopped |
| wip/perf | D1 fra1, D2 poster hash, D4 lazy charts, D6, D7, avatar shrink | 24 files, big (server-loaded pages) - review carefully |
| wip/housekeeping | H1 migration headers, H3 docs, G3 dead code | 40 files |
| claude/node-test-runner | `scripts/node-test/` plain-Node test runner for Linux sandboxes | done (148 tests pass); optional |

## Decisions made with Toby's approval (he agreed to the whole list)
- Only Toby renames players (I5). Public player list stays (I4). Site hidden from search engines (I8).
- Auto-confirm: one night per weekend, ties go to the EARLIER night (I7). "Maybe" voters get the game-day alert (I12).
- Still unanswered: I1 (weekend polls still used? - blocks G1), I2, I3 (4 Dec leftover live game), I6, I9, I10 (correct 2 game dates - needs DB write approval), I11.

## Rules still in force
Designs before anything visual (E1, E2, E4, E9, F1, C2, B9 need mockups first - a design helper was stopped before saving).
Ask before every push, every DB migration on production, and the date corrections. Changelog entry with each release.

## Next steps (in order)
1. Review + finish wip/sec-db (A1 is the one real security hole) and wip/money-save (B1, B2 before New Year's Eve).
2. Review/merge sec-app, bugs, money-flow, housekeeping, perf; run vitest, eslint, build, tsc.
3. Ask Toby to apply the migrations and to push; add the changelog entry.
4. Then designs for the visual items, Release 2/3 per the list.

## Watch out
- The cloud "Linux workspace" can't run next build/vitest (Windows-only native parts) and has no internet. Work from Windows (Claude Code) for building and pushing.
- Running two copies of Claude Desktop (the acct-second script) broke the Linux workspace until the other copy was closed.
