# Handoff — 19 December 2026, ~14:50 UTC (Claude Desktop, Sonnet 5)

## Live state

- Live site version: **v2.12.129** (top of `src/lib/changelog.ts`) — the Omaha rules
  guide, the hand helper, the stat-tile redesign, and the £ icon fix. All confirmed
  live on https://poker-i-barely-know-her.vercel.app (checked via the changelog page
  directly, since GitHub's commit-status API got rate-limited from polling).
- `main` is at `b5629f0` ("Roadmap: mark Round 9 shipped"), pushed and deployed.
  Working tree is clean. Nothing is mid-merge.

## In progress

Toby sent a big batch of feedback after seeing Round 9 live (screenshots of his
phone + the How It Works page). Scoped it with him via AskUserQuestion, then
started **five parallel sessions**, each in its own worktree off `main`
(`b5629f0`), none has reported back yet:

1. **`fix-omaha-guide-pacing-150cc0`** (branch `claude/fix-omaha-guide-pacing-150cc0`)
   — Toby: "the how to guide on omaha is too quick and there are alignment
   issues." Slowing the Omaha-guide demo animations and fixing layout bugs at
   375px, in `src/app/how-it-works/_demos/*`.
2. **`hand-helper-ux-polish-6469a3`** (branch `claude/hand-helper-ux-polish-6469a3`)
   — suit-first-then-rank card picker (currently shows all 52 cards in 4 rows),
   ascending rank order (2→A, not A→2), nicer-looking cards, a less bland
   "your best hand" reveal. Files: `CardPickerSheet.tsx`, `HandHelperSheet.tsx`,
   `PlayingCard.tsx`. **Do not build photo-capture of table cards** — Toby asked
   for it but it conflicts with the hand helper's "nothing leaves your device"
   privacy promise; explicitly deferred, needs a real scoping conversation first.
3. **`stattile-games-sessions-icon-803d90`** — two small jobs: replace the
   Sessions tile's icon with a custom "overlapping playing cards" icon (Toby
   picked this from 3 options I gave him), and reuse the `StatTile` pattern on
   the Games page if there's anything suitable there.
4. **`live-table-menu-clarity-2a34ee`** — Toby: "it isn't obvious we have
   multiple features within the 3 dot menu and it's right next to another
   bigger 3-dot menu that does less." First of three bigger overhauls Toby
   wants (he chose this one first; the other two — sound effects, end-game
   screen — are **explicitly on hold** until this one is reviewed and merged,
   per his "one at a time" answer).
5. **`monochrome-app-icon-fa5395`** — real bug, diagnosed this session: Android
   13+'s "themed icons" feature reduces our chip+spade icon to a plain grey
   triangle on Toby's home screen and PWA splash (the thin ring/tick details
   don't survive the OS's monochrome-silhouette extraction, only the bold
   spade shape does, and that alone reads as a triangle). Fix is a proper
   hand-designed `purpose: "monochrome"` icon in `public/manifest.webmanifest`,
   not relying on auto-derivation.

**None of these have reported back yet** — the next session should check
`ListAgents` / session notes for each, review the diff, run `npm run check`,
merge into `main` one at a time (same pattern as the HH1/HH2 merge earlier
today — watch for import-line conflicts in shared files like
`LiveGameBoard.tsx` / `MoreMenu.tsx` if #4 and the earlier HH1/HH2 work both
touched them), visually verify at 375px, then ask Toby before pushing.

## Waiting on Toby

- **Pot icon design**: Toby said "show me a few options first" for replacing
  the Home page's Coins icon (Total Pot / Biggest Pot tiles) with a custom
  "pot of chips" illustration — he doesn't like the current Coins icon (reads
  as "1s" to him at low opacity). I sent him a 3-option HTML mockup
  (`pot-icon-mockup.html`, in this session's scratchpad — not in the repo) —
  option B ("chip mound", a simple stacked-ellipse pile) was the clearest at
  the actual 20%-opacity/80px size the real `StatTile` uses; options A
  (cauldron) and C (overflowing pot) read muddier at that size. **No session
  started for this yet** — wait for Toby's pick, then build it (probably
  bundle with whichever of the other sessions is still live, or a new small
  one) the same way the Sessions-icon one was done (custom SVG matching
  `icon: LucideIcon`'s prop surface).
- **An old "Fix UI-8" session** (`wt-rebuy-overflow`, branch
  `ui-8-rebuy-overflow`, commit `9844f26`) is still sitting there, built and
  presumably ready, waiting for Toby to type the literal words "push it"
  before it ships (a rebuy-button text-cutoff fix). Not touched this session.
- Sound effects overhaul and end-game screen overhaul: both scoped as real
  asks from Toby, both explicitly deferred until the live-table-menu fix
  (#4 above) is done and reviewed.

## Next steps

1. Check in on the five sessions above (`ListAgents`, read their notes/diffs).
2. Merge each into `main` as it finishes: review diff → `npm run check` →
   visual check at 375px → commit → ask Toby before `git push origin main`.
3. Once merged and deployed, update the changelog ordering if two sessions
   picked the same next version number (known recurring issue — see
   `docs/HANDOFF.md`'s merge-conflict notes; resolve by hand, re-grep for
   stray `<<<<<<<`/`=======`/`>>>>>>>` markers after every merge).
4. When Toby answers the pot-icon question, build that (small, same pattern
   as the Sessions icon).
5. After the live-table-menu fix ships and Toby's reviewed it, start the next
   of the two remaining big overhauls (sound effects or end-game screen —
   ask which he wants next, don't assume).
6. Many old worktrees under `.claude/worktrees/` and the top-level `wt-*`
   folders are leftover from already-merged rounds (HH2's worktree in
   particular, `hh2-omaha-rules-guide-4f120f`, should have been cleaned up
   already). Not urgent, but worth pruning with `git worktree remove` next
   time there's a lull — don't do it mid-task while other sessions may still
   reference their own worktrees.

## Watch out

- GitHub's commit-status API (`api.github.com/repos/.../commits/<sha>/status`)
  got rate-limited this session from repeated polling loops across many
  pushes today. If it happens again, verify deploys by checking the live
  changelog page (`/changelog`, expand the latest day) instead of polling the
  API.
- `next build --webpack` has twice crashed with a webpack/wasm-hash internal
  error (`WasmHash._updateWithBuffer`) right after a merge — both times it was
  a stale `.next` cache, fixed by `rm -rf .next` before rebuilding. Not a real
  regression; check this before worrying about merged code.
- The five new sessions were all briefed to run their own `npm run check`,
  add their own changelog entry (told to check the *current* latest version
  first, not assume one — expect version-number collisions between sessions
  that started at the same time, same as HH1/HH2 earlier today; resolve by
  hand when merging).
