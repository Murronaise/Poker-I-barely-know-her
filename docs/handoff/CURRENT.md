# Handoff — 19 December 2026, ~21:30 UTC (Claude Desktop, Sonnet 5)

## Live state

- Live site version: **v2.12.135** (top of `src/lib/changelog.ts`) — confirmed
  live on https://poker-i-barely-know-her.vercel.app via GitHub's commit-status
  API (reached "Deployment has completed" after each push this session).
- `main` is clean, nothing mid-merge, no uncommitted changes.

## What happened this session

Picked up a stale `CURRENT.md` describing "5 parallel sessions, none reported
back yet." All 5 were actually finished (sitting as uncommitted/committed
diffs in their worktrees) and have now been reviewed, merged and shipped:

1. Sessions icon + Games stat tiles → `OverlappingCards.tsx`
2. Live-table menu clarity — removed the duplicate bottom-sheet menu
3. Hand-designed monochrome app icon (Android themed-icon fix)
4. Hand Helper UX polish (suit-first picker, ascending ranks, nicer cards, tiered reveal)
5. Omaha guide pacing (slower demos, pause button, fixed caption layout jump)

Plus, after this session's own work:

6. **New pot icon.** Toby didn't like the Coins icon ("reads as 1s" at low
   opacity). Iterated through several rounds of options shown inline via the
   visualize tool (cauldron/chip-mound/overflowing-pot, then leprechaun-pot-of-gold
   variants, then buckets) before landing on a plain bucket with coin ellipses
   and a £ mark. Built as `src/components/icons/PotBucket.tsx`, wired into the
   Total Pot / Lifetime Pot tiles on Home, Games and Stats (not the small
   inline `Coins` badges elsewhere — those stay, a detailed icon would be too
   busy at 12-16px). Shipped as v2.12.135.

**Correction to the previous handoff note:** the "waiting on Toby" items it
listed turned out to already be done, discovered only by checking git history
directly rather than trusting the doc:
- `wt-rebuy-overflow` (UI-8) — already merged into `main` weeks ago
  (`9844f26`), live as "Rebuy buttons fit on phones". Worktree and branch
  removed this session (fully merged, nothing lost).
- B11 (pay-winners netting) and B12 (stats agreeing / name merges /
  break-even nights) — also already shipped weeks ago. Ticked off properly in
  `docs/site-review-2026-12-11.md` (they were unticked there despite being
  live — that doc had drifted from `docs/dev-roadmap-2026-12-15.md`, which is
  the more actively maintained one).
- B10's `game_events` migration — confirmed applied via Supabase
  `list_migrations` (the review doc said "not yet applied"; it has been since
  14 Dec).

**Lesson:** when a handoff note says something is "waiting," verify against
git log / `list_migrations` / the live site before acting on it — notes go
stale fast with multiple sessions working in parallel.

## Waiting on Toby

- **Which overhaul next: sound effects or end-game screen.** Both are real,
  scoped asks from Toby; both were explicitly deferred ("one at a time") until
  the live-table-menu fix was reviewed. That fix is now shipped and live —
  this is unblocked, just needs Toby's pick.

## Real remaining backlog (lower priority, not blocking anything)

- **A8 (site-review doc), one sub-item left:** profile photo links can point
  to any website; should be restricted to the app's own storage. Needs a
  migration. Low risk, not started.
- **H5 (site-review doc):** the live-table/money file was split from 2,026 to
  1,474 lines (27% smaller) on 14 Dec, deliberately partial — it's an L-sized,
  explicitly risky refactor. The doc's own suggestion is to finish this
  together with E9 and B1 rather than alone.
- **CCTV clip-capture** (dev-roadmap doc) — scoped and confirmed feasible, but
  needs Toby's own Home Assistant automation work and his actual camera
  before any poker-tracker code. Not something to pick up autonomously.
- ~74 old worktrees on disk (`.claude/worktrees/*` and top-level `wt-*`),
  almost all already merged. Safe to prune with `git worktree remove`
  whenever there's a lull — not urgent, don't do it mid-task.

## Watch out

- GitHub's commit-status API can get rate-limited from repeated polling in a
  short session — if it stalls, check the live `/changelog` page directly
  instead (it's a client component, so view it in an actual browser tab, not
  `curl`, which won't see the client-rendered content).
- Changelog version numbers collide often when multiple branches each assume
  they're bumping from the current top version. Resolve by hand during merge,
  descending order, re-grep for stray `<<<<<<<`/`=======`/`>>>>>>>` markers
  after every resolution.
- `docs/site-review-2026-12-11.md` lags real shipped state — treat
  `docs/dev-roadmap-2026-12-15.md`'s "What's settled" section as the more
  current source, and verify anything that looks stale against git log before
  treating it as still open.
