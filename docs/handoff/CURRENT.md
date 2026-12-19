# Handoff — 19 December 2026, ~22:55 UTC (Claude Desktop, Sonnet 5)

## Live state

- Live site version: **v2.12.138** (top of `src/lib/changelog.ts`) — confirmed
  live on https://poker-i-barely-know-her.vercel.app.
- Latest `main` commit: **`e3c9beb`** "Fix Sessions tile icon reading as a
  blob instead of two cards" — pushed and confirmed deployed (checked the
  live DOM directly: the new masked-icon markup is present on `/`).
- `main` is clean, nothing mid-merge, no uncommitted changes. The only
  untracked file is `.claude/launch.json`, which is deliberately untracked
  (see `docs/HANDOFF.md` / commit `df1925e`) — don't commit it, and if you
  ever need to rewrite it, read it first (see Watch out).
- Checked all ~65 old worktrees (`.claude/worktrees/*` and top-level `wt-*`
  in the parent folder) — none are dirty. Nothing lost, nothing to save.

## What happened this session

Continued from the Hand Helper "what could beat you" feature (already shipped
as v2.12.137 before this session's visible work began). In order:

1. **Fresh UI/UX audit** (Toby: "Fresh audit") → a subagent found 9 rough
   edges across the live site. Verified each by hand on the live site before
   touching code — 3 turned out to be false positives (see Watch out), 6 were
   real and fixed. Shipped as **v2.12.138** in commit `4c65b4f`:
   - Rivals card showed opponent initials instead of their photo (no
     `avatarMap` was threaded down to `ProfileRivals` — fixed by passing it
     through from the server page).
   - Home's superlatives carousel clipped the first card's title right after
     load (auto-scroll started drifting too soon — delayed the start).
   - Leaderboards' two filter-pill rows were hard-clipped with no scroll
     hint, even though the fade component (`EdgeFadeRow`) was already wired
     up — the `<nav>` wrappers just needed `min-w-0` to respect their
     container width instead of growing past the viewport.
   - Two achievement descriptions ("In The Black", "Comeback Kid") were
     getting clipped by the 3-line description clamp — shortened both.
   - The changelog's mobile metadata strip (version range + counts) was
     squeezed side-by-side into a cramped wrap — stacked it into two
     full-width lines.
   - Login's password field had a `••••••••` placeholder that looked
     pre-filled — removed it.
2. **Performance pass** (Toby: "it's a bit slow... feels like it's
   lagging"). Ran PageSpeed Insights on the live homepage: 99/100
   performance, 1.1s FCP/LCP — genuinely fast. Investigated the Lighthouse
   "non-composited animations" flag and confirmed it's a false lead (see
   Watch out). Toby asked to pause the one real, confirmed-safe win first:
   the Home superlatives carousel ran its `requestAnimationFrame` loop
   forever regardless of visibility. Added an `IntersectionObserver` that
   pauses it off-screen, independent of the existing hover/touch pause.
   Shipped in commit `9fe1fff`. **Not yet confirmed whether this actually
   fixed the felt lag** — Toby hadn't said either way when this session
   ended (see Waiting on Toby).
3. **Sessions tile icon bug** (Toby sent a screenshot: "it's meant to be
   cards but it doesn't [look like cards]"). The two overlapping card
   outlines in `OverlappingCards.tsx` crossed each other with no depth cue,
   reading as one blob at the tile's 20%-opacity treatment. Mocked up
   options via the visualize tool, Toby picked "more spread" but flagged the
   overlap still looked wrong ("the z axis looks wrong") — fixed properly by
   masking the back card where the front card covers it (SVG `<mask>`, not
   just draw-order), so the overlap now reads as actual depth. Shipped in
   commit `e3c9beb`.

## Waiting on Toby

- **Does the carousel pause fix (`9fe1fff`) actually help the felt lag?**
  Not yet confirmed either way. If it's still laggy, the next real lever is
  the app's pervasive `backdrop-blur-xl` + decorative `blur-3xl`/`blur-md`
  glow effects — genuinely expensive on real mobile GPUs during scroll, but
  it's core to the whole design system (see `CLAUDE.md`), so don't touch it
  without walking Toby through the visual tradeoff first.
- No other open questions or pending approvals.

## Next steps

1. Ask Toby (if he hasn't already said) whether the home screen still feels
   laggy after the carousel fix, before considering the blur-effects angle.
2. **Missed a changelog entry**: commits `9fe1fff` (carousel pause — purely
   internal/invisible, arguably fine to skip) and `e3c9beb` (Sessions icon
   fix — visually player-facing, should really get one) shipped without a
   changelog bump. Add a `2.12.139` entry covering at least the icon fix
   next time you touch the changelog, rather than leaving the gap.
3. Lower-priority backlog, unchanged from the previous handoff and still
   accurate:
   - **A8 (site-review doc):** profile photo URLs can point to any website;
     should be restricted to the app's own storage. Needs a migration. Not
     started.
   - **H5 (site-review doc):** the live-table/money file refactor is
     deliberately half-finished (2,026 → 1,474 lines on 14 Dec). The doc's
     own suggestion is to finish it together with E9 and B1, not alone.
   - **CCTV clip-capture** (dev-roadmap doc): scoped and feasible, but
     blocked on Toby's own Home Assistant automation + camera. Not something
     to pick up autonomously.
   - ~65 old worktrees on disk, all confirmed clean/merged this session —
     safe to prune with `git worktree remove` in a lull, not urgent.

## Watch out

- **Local dev-server preview is unreliable in this environment.** Earlier
  this session, brand-new routes and edits to existing pages didn't show up
  in the local dev server even after full restarts and `.next` cache
  clears — confirmed the running process pointed at the right
  `node_modules`, so it looks like an environment/sandboxing quirk, not a
  code issue. Workaround: rely on `tsc --noEmit`, `eslint`, `vitest run`, and
  `next build --webpack` for verification, and use the LIVE site
  (`poker-i-barely-know-her.vercel.app`) via the browser tools for visual
  checks — reading already-deployed state works fine, it's only *local*
  edits that don't reflect.
- **Three audit findings that look real but aren't — don't "fix" these:**
  - Nav drawer backdrop bleed-through: only reproduces mid-animation in a
    screenshot taken too early; settles cleanly within a second.
  - Service worker registration error in the browser pane's console: `/sw.js`
    serves correctly in production (verified via `curl`), and push
    notifications are a mature, working feature for the real user group —
    this is almost certainly the sandboxed browser pane restricting the
    Service Worker API, not a production bug.
  - `Uncaught Error: Minified React error #418` (hydration mismatch) on the
    live site: didn't reproduce locally in dev mode, which would show a full
    readable warning if it were a real code-level mismatch. Likely a
    browser-pane/extension-interference artifact.
- **Lighthouse's "Avoid non-composited animations" flag is a red herring.**
  It blamed 19 elements (the `rise-in`/`fade-up`/`count-pop`/`chip-drop-in`
  entrance animations) on `background-position-x`, but direct DOM inspection
  confirmed none of them have any `background-position` rule — the only real
  `background-position` animation in the codebase (`.text-shimmer`) isn't
  even used on the home page. Looks like a Lighthouse/Tailwind-v4 tooling
  quirk. Don't spend time chasing it.
- `.claude/launch.json` was accidentally overwritten earlier this session via
  `Write` without reading first, and had to be reconstructed by probing ports
  with `preview_start`. **Always `Read` it before `Write`-ing to it.** It's
  intentionally untracked by git (commit `df1925e`), so losing it doesn't
  show up in `git status` as a warning sign.
- Changelog version numbers still collide when multiple branches each assume
  they're bumping from the current top version — resolve by hand, descending
  order, re-grep for stray conflict markers after merges (carried over from
  the previous handoff note, still true).
