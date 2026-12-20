# Handoff — 20 December 2026, ~evening (Claude Desktop, Sonnet 5)

## Live state

- Live site version: **v2.12.157** (top of `src/lib/changelog.ts`) — confirmed
  live on https://poker-i-barely-know-her.vercel.app (checked both pages below
  directly in a browser, mobile width, after deploy).
- Latest `main` commit: **`2ba0dc9`** "Merge: Redesign the Stats page as a
  money-vault ledger" — pushed, and GitHub's commit-status check for it
  reports `success`.
- `main` is clean. The only untracked file is `.claude/launch.json`
  (deliberately untracked, see `docs/HANDOFF.md`) — don't commit it.
- All worktrees checked for uncommitted changes (`git worktree list` +
  `git status --short` on each); only `.claude/launch.json` showed up
  anywhere, same as above. Nothing lost, nothing to save.

## What happened this session

This was a **page-by-page visual redesign pass**, applying the site's
established high-fidelity look (foil edges, ticket/award motifs, glowing
rings) to pages that were still visually flat. Toby said usage is nearly
out until the weekly reset and asked for a handover once Stats shipped.

Shipped this session, each via a dispatched Opus background agent (full
read of the target file(s) first to find the protected-logic boundary, a
tightly scoped brief, then personal review + merge + `npm run check` +
push):

1. **Me / Account page** — member-card profile link, tidier settings cards.
   `v2.12.153`.
2. **Rivals page** — fight-poster theme (green/pink corners, VS badge,
   tug-of-war score bar, fight tickets for past meetups). `v2.12.154`.
3. **Rivals pink → cyan** — Toby didn't like the pink accent; asked via
   `AskUserQuestion`, he picked cyan (`#22d3ee`, matches the site's existing
   secondary accent). `v2.12.155`.
4. **Leaderboards** — trophy-cabinet theme: podium + lane race with medal
   coins, gold season-champion plate, numbered name-plate category pills.
   New shared `RankMedal.tsx`. `v2.12.156`.
5. **Stats page** ("Pot Breakdown") — money-vault ledger theme: vault-dial
   header, Hall of Records as safe-deposit boxes (locked when a record
   doesn't exist yet), Volume by Player as a ruled ledger with a
   double-underlined total. `v2.12.157`.

All five are reviewed, merged to `main`, `npm run check`-clean, pushed, and
visually confirmed live. Nothing from this list is left half-done.

In the middle of this, Toby also asked for a planning survey: "what pages
are left to redesign?" — I built an accurate done/not-done list by checking
`git log -- <file>` for an actual **"Redesign the X page"** commit per file
(far more reliable than guessing from memory or from `bg-white/5
backdrop-blur-xl` classes, which persist under the new treatment too). That
survey is reproduced in full under **Next steps** below, since it lives in
this account's own memory, which the other account can't read.

## Waiting on Toby

Nothing. The last push ("Push it and prep the handover") has already
happened — no pending approvals or unanswered questions.

## Next steps

Work this list top-down unless Toby names a different page. Same workflow
every time: read the full target file(s) first, identify the exact
line-number boundary between protected logic (state/hooks/computed values)
and safe-to-restyle JSX, grep for every shared/imported component to black-box
it in the brief, dispatch an Opus agent (`isolation: "worktree"`), then
personally review the diff (`git diff <merge-base> <branch> | grep "^@@"` to
confirm no hunk touches the protected-logic line range) before merging.

1. **Player profile page** (`src/app/profile/[player]/ProfileClient.tsx`).
2. **Individual game detail page** (`src/app/games/history/[id]/page.tsx`).
3. **Remaining Home dashboard pieces** that never got the pass:
   `HeadlineStats.tsx` (top stat-tile row), `HomeHero.tsx` (next-game/calendar
   banner), `LifetimeProfitPanel.tsx`, `GameAlertsCard.tsx`, `BalanceChip.tsx`.
   (Other Home pieces — `SuperlativesMarquee`, `SeasonRace`, `MyStatsStrip`,
   `RecentSessionsPanel` — are already done, from before this session.)
4. **How It Works guide** (`src/app/how-it-works/page.tsx`).
5. **Changelog / "What's New" page** (`src/app/changelog/page.tsx`).
6. **Season recap pages** (`src/app/recap/[year]/page.tsx` and
   `.../[quarter]/page.tsx` — the Awards Night / quarterly wrap).
7. **New Game creation flow** (`src/app/games/create/page.tsx`).
8. **Add Player form** (`src/app/players/new/page.tsx`).
9. **RSVP landing page** (`src/app/rsvp/[token]/page.tsx`).
10. **Auth pages**: login, signup, forgot-password, reset-password.
11. **Live game table + TV/watch spectator views** (`src/app/games/[id]/...`)
    — deliberately last. CLAUDE.md flags a fragile chip-drop animation
    pattern here (`ChipStackShape`); this page needs a tighter-scoped brief
    and more hands-on review than the others got.
12. **Admin tools** under `src/app/admin/*` (attendance, auto-confirm,
    feedback, live-games, merge, payouts, restore, roles, test-games, visits,
    the admin hub) — Toby's own internal pages. He confirmed on 2026-12-20
    these are in scope too; do them last.

Already done, for reference, so you don't re-survey from scratch: Home
(partial, see item 3 above), Players roster, Games page, Polls calendar, Me /
Account, Rivals, Leaderboards, Stats (all five from this session, listed
above, plus the pre-existing Home/Players/Games/Polls work from earlier
sessions).

## Watch out

- **Changelog version collisions are routine, not a bug.** Every agent's
  worktree branches from whatever `main` was at dispatch time. If two agents
  run back-to-back before the first merges, both pick the same next version
  number independently — this happened again this session (Leaderboards and
  Stats both grabbed `2.12.156`). Resolve at merge time: keep both entries,
  renumber the later one to stack on top, re-grep for stray `<<<<<<<` /
  `=======` / `>>>>>>>` conflict markers after resolving.
- **`ChipStackShape`** (`src/components/ChipStackShape.tsx`) is shared by the
  Home/Leaderboards lifetime-profit chart *and* the Stats pot-size chart —
  CLAUDE.md flags it as fragile. Any brief touching a page with this chart
  must explicitly forbid touching `style={{ overflow: "visible" }}` on
  `<BarChart>`, `isAnimationActive={false}` on `<Bar>`, or the
  `<ChipStackShape>` props/palette — only the chart's surrounding card chrome
  is fair game.
- **`StatTile`** (`src/components/StatTile.tsx`) is shared across Games,
  Profile, Home, Stats, and a couple of social-share (`opengraph-image.tsx`)
  renders. Treat it as an untouched black box in every brief; only its grid
  wrapper is restylable.
- **Local dev-server preview (`preview_start name:"stat-tile"`, port 3231) is
  unreliable** — it has repeatedly served stale, pre-redesign content even
  right after a verified-fresh build (most recently confirmed again this
  session). Don't chase it: rely on code review + `npm run check` + checking
  the *live production* site after pushing instead. Dispatched background
  agents run their own separate `npm run dev` inside their own worktree via
  Bash — that mechanism has been reliable, this is only about *this*
  session's own local preview.
- **The reliable way to tell if a page is already redesigned**: check
  `git log --oneline -3 -- <file>` for an actual **"Redesign the X page"**
  commit message. Don't trust memory, and don't trust the presence of
  `bg-white/5 backdrop-blur-xl` classes — they persist as a base layer under
  the new foil/ticket motifs even after a page is redesigned.
- A large pile of old worktrees sits on disk (`.claude/worktrees/*` and
  top-level `wt-*` in the parent folder, ~70+ of them) — checked this session,
  all clean/merged, nothing to lose. Two from today specifically
  (`worktree-agent-ab61b42ccd4369a4c` for Leaderboards,
  `worktree-agent-aa8d801143aa88c26` for Stats) are fully merged and safe to
  remove along with the rest whenever there's a lull (`git worktree remove`).
  Not urgent.
- **Lower-priority backlog, carried over, still accurate and still not
  started:** A8 (profile photo URLs can point to any site; needs a
  migration), H5 (live-table/money file refactor deliberately half-finished —
  the site-review doc's own advice is to finish it together with E9 and B1,
  not alone), CCTV clip-capture (blocked on Toby's own Home Assistant +
  camera hardware, not something to pick up autonomously), the three
  end-game-screen redesign mockups (A/B/C, sent to Toby a while ago, no
  response yet).
