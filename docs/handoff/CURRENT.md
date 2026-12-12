# Where things stand

**When / who:** 12 Dec 2026, ~16:00 UTC, Claude Sonnet 5 on Toby's account (the
session that took his 20-item feedback list and worked through Groups 1/2).
Handing off because this account is at 80% of its 5-hour limit and 90% of its
weekly limit.

## Live state
- **Live: v2.12.0** (unchanged this session) — nothing from today has been
  pushed to `origin/main` yet. Toby's said "good to go once we've done these
  last changes" (meaning the chip-discrepancy feature below) — push once that's
  merged and tested, pending his final OK.
- **Local `main`** is at commit `5d70987` ("Merge feat/achievements"), which
  already includes everything from Group 1 and the achievements batch (see
  below). `src/lib/changelog.ts`'s top entry is v2.12.5 — that's accurate for
  everything merged so far, but NOT for the chip-discrepancy work still
  in `wt-discrepancy` (see In progress).

## In progress — the real remaining work

**Done.** The chip-discrepancy feature landed after all (the agent finished
right as this session was writing the handoff) — reviewed, migration applied
to live Supabase (`xoieumkfbuslquqgkeox`), merged into `main` as commit
`b500011` ("Merge feat/chip-discrepancy"), worktree/branch cleaned up. One
thing still to confirm: `npm run check` was re-run on `main` after the merge
but this session hit its usage limit before the result came back — **check
`npm run check` passes on current `main` before pushing** (it passed in the
worktree pre-merge and the merge was clean, so this should just be a
formality, but confirm).

What shipped, for the record: the "Auto-Balance" button (fires when a live
game's chip count doesn't match the buy-in pot) now splits the gap as an
equal £ amount across every player instead of scaling proportionally to
stack size; a new `games.chip_discrepancy_pence` column (nullable, signed:
positive = over, negative = short) records when this happened; and both the
live Results screen and the historical game-detail page show a short
explainer note when it's non-null. One judgment call worth knowing about:
editing an already-saved historical game (`updateGameAndPlayers`, the admin
"edit game" flow) preserves the existing stored discrepancy rather than
wiping it to null — wiping it on an unrelated metadata edit would erase a
real record.

**Everything is now merged into local `main`, nothing pushed.** Push is the
only thing left — see Waiting on Toby below.

## Already shipped this session (merged into local `main`, not yet pushed)

From Toby's 20-item list, Group 1 (quick config fixes) and the achievements
batch he approved — all tested, all in `src/lib/changelog.ts` as v2.12.4 and
v2.12.5:

- Chip denominations fixed: white 10p, red 20p, green 50p, blue £1, black £2.
- New-game defaults: £25 buy-in, 60-min blind levels, custom schedule
  pre-filled 10/20→20/40→30/60→40/80→50/£1.
- Seat draw always seats + deals Toby (`ADMIN_PLAYER`) first; everyone else
  still random.
- Revolut removed from the whole app layer (DB column `users.revolut_handle`
  deliberately left alone — dropping a column needs separate sign-off).
- Poll "who voted" preview now closes immediately on release instead of
  sitting for 4-8s (it was a toast with a fixed timer, not a true hold-to-
  preview).
- Bank-holiday poll generation fixed: previously only checked "Sunday before
  a Monday holiday"; now checks any weekday before any bank holiday. Backfilled
  the two gaps this found on the **live** 2026/2027 yearly-calendar polls
  (2026-12-31, 2027-12-27) — additive only, no existing poll_options touched.
- iOS install instructions now mention Safari's toolbar can be top or bottom
  of the screen (Settings → Safari → Tab Bar) — that's what confused Kai.
- 10 new achievements: Grand Slam, Bad Beat, Death March, The Regular,
  Dinner's On Me, Steady Hand, The Whale, Marathon Man, Clean Sweep, The
  Philanthropist — all pure functions of existing session data, no new
  tracking needed.

Cast-to-TV (from Toby's list) turned out not to be a code bug: both TVs are
genuine Android TV, Toby casts via Chrome on Android, and the real cause was
Chrome's "Nearby devices" Android permission being off — Toby's since enabled
it. **Ask him if he's retested casting yet** — if it still fails, that's a
real investigation, not a quick fix.

## Waiting on Toby
- **Push to origin/main** — everything (Group 1, achievements, chip-discrepancy)
  is merged into local `main` and ready. He's pre-approved this ("good to go
  once we've done these last changes") but confirm `npm run check` is green on
  `main` first (see above), and confirm with him at the moment of pushing per
  house rules.
- **Whether cast-to-TV now works** after he enabled Chrome's local-network
  permission.

## Parked for later — Group 3 (visual, needs mockups first)

Toby explicitly said this is for the other account to do, separately from the
handoff above — **not urgent, not blocking**, just not started:
- Cast-to-TV UI rework (the QR code currently shown is actually useless — it's
  generated on the phone, not the TV, and TVs don't have cameras; this whole
  sheet needs rethinking, not patching).
- Changelog page redesign ("too messy") — haven't looked at *why* yet beyond
  reading the current page; it already does collapsible-per-version +
  grouped-by-category-then-type, so "messy" likely means too much visual
  weight per line item (boxed background + icon + border for every single
  line) rather than a structural problem.
- Game-finalized screen: collapse leaderboards by default (currently open,
  "take up too much room").
- Lifetime profit graph: "the chips look weird" — haven't investigated what
  specifically, just know where the chart lives (`ChipStackShape` in
  `src/app/page.tsx`, a custom Recharts bar shape — see AGENTS.md's note on
  not breaking its animation).
- Feedback section for players — net new feature, no existing code to extend.
- Prompt signed-in players to finish account setup / install the app if they
  haven't — net new feature.
- Flash the payments button on a game-summary page when someone (including
  the viewer) hasn't been marked paid — fairly well-specified already, might
  not even need a full mockup, just a visual-treatment decision (pulse? glow?
  badge?) before building, per the standing design-before-build rule.

Per standing house rules: show mockups before building any of these, same as
always.

## Rules still in force
Ask before every push to `origin/main`, every DB migration on production
(the chip-discrepancy migration above is the one exception already walked
through step-by-step — still apply it deliberately), deleting data, and
anything visual before mockups are shown. Mix models across worktrees to save
usage. Changelog entry with every release.

## Watch out
- `git worktree add -b <name> main` with no explicit destination path silently
  creates the worktree as a SUBDIRECTORY of the current repo (e.g.
  `poker-tracker/main`) instead of a sibling — always give the full path
  explicitly: `git worktree add -b <name> "../wt-<name>" main`.
- `git worktree remove` can leave an empty folder behind if the worktree had a
  `node_modules` junction in it (git doesn't always clean up a junction the
  same way as a normal dir) — if `ls` still shows the folder after removal,
  `cmd //c rmdir` the junction, then the folder.
- The `save_game` Postgres function must be replaced *whole* (`create or
  replace`) — there's no way to add one column to it without pasting the
  entire existing function body back in with the addition. Copy the current
  one from `supabase/migrations/save_game_rpc.sql` exactly before adding to it.
- The bank-holiday yearly-poll generator (`src/app/api/polls/initialize-calendar/route.ts`)
  only ever ran for Sunday-before-a-Monday-holiday until this session — if you
  ever touch it again, remember Fri/Sat are unconditional and don't get the
  `is_bank_holiday` flag (it's only meaningful for the "this day only because
  tomorrow's a holiday" explanation).
