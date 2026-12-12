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

**One branch, one task, uncommitted, very close to done:**

- **`feat/chip-discrepancy`**, worktree `../wt-discrepancy` (node_modules
  junctioned, `.env.local` copied, same pattern as always). Branched from
  `main` at `5d70987`.
- **What Toby asked for:** when the live table's chip count doesn't match the
  buy-in pot, the "Auto-Balance" button used to scale every player's cash-out
  *proportionally* to their own stack — so winners ate the biggest share of any
  shortfall. Toby wants it split as an **equal £ amount across every player**
  instead, and the results page to explain when/how much it happened for a
  given game.
- **What's done:** a subagent implemented this full-stack — rewrote the
  Auto-Balance math to an exact-pence even split (with floor-clamping at £0 and
  leftover redistribution, so it still always balances to the penny the
  database requires); added a `chipDiscrepancyPence` state that's set by
  Auto-Balance and reset to `null` by every other path that changes a
  cash-out; threaded it through `games-db.ts` (`SaveFinalizedGameInput`,
  `GameWrite`, both the `save_game` RPC path and the legacy fallback write,
  and the read-back into `HistoricalGame`); wrote
  `supabase/migrations/chip_discrepancy.sql` (adds `games.chip_discrepancy_pence`,
  nullable integer, signed — positive = over, negative = short — and a
  `create or replace` of `save_game` that accepts/stores it); and added an
  explainer note to both `ResultsScreen.tsx` (live) and
  `GameHistoryDetails.tsx` (history) for when the field is non-null.
- **What's left — do this first:**
  1. Check `git -C ../wt-discrepancy log --oneline -3` and `git -C
     ../wt-discrepancy status --short` — when I handed off, the agent had
     edited every file but not yet committed (it was mid-way through running
     `npm run check` / writing the changelog entry / committing). It may have
     finished since; if there's a commit, read the agent's final report (if
     this session is still open, it's earlier in this transcript) or just
     review the diff fresh.
  2. **Read the migration file (`supabase/migrations/chip_discrepancy.sql`)
     carefully before applying it** — check it against the existing
     `supabase/migrations/save_game_rpc.sql` (same function, `create or
     replace` with the new field added, nothing else changed: same
     validation, same locking, same grants). Apply it to the live Supabase
     project (`xoieumkfbuslquqgkeox`) yourself via the Supabase MCP
     (`execute_sql` or `apply_migration`) — this is a real schema change to
     production, additive and low-risk (nullable column, `create or replace`
     function), but still apply it deliberately, not blindly.
  3. Spot-check the even-split algorithm actually does what it's supposed to
     (exact-pence, clamps at £0, redistributes remainder, never leaves cents
     unbalanced) — the exact pseudocode Toby's session specified is in this
     conversation's history if you need to compare; otherwise just read
     `LiveGameBoard.tsx`'s Auto-Balance handler and reason through a couple of
     cases by hand (e.g. 3 players, £7 over, one near £0).
  4. Run `npm run check` in the worktree if not already green.
  5. Merge `feat/chip-discrepancy` into `main` (`--no-ff`, like the other
     merges this session), run `npm run check` on `main` again, remove the
     worktree and branch.
  6. Everything (Group 1 + achievements + this) is then ready to push. **Ask
     Toby before pushing** — he said "good to go once we've done these last
     changes," which should cover this, but confirm rather than assume.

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
- **Push to origin/main**, once the chip-discrepancy merge above is done and
  tested — he's pre-approved this ("good to go once we've done these last
  changes") but confirm at the moment of pushing per house rules.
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
