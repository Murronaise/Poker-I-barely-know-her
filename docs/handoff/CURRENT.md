# Where things stand

**When / who:** 12 Dec 2026, ~11:15 UTC, Claude Sonnet 5 on Toby's account (the
`/pickup` session that continued the sec-app review from 11 Dec).

## Live state
- **Live: v2.12.0** (commit `23d88a1`), pushed and deployed today. GitHub "checks"
  workflow green; spot-checked the live site — security headers, `robots.txt` and
  the changelog page all serve correctly.
- What shipped: merged `wip/sec-app` — A5 (reset-password page-side fix), A6
  (hard-coded admin email removed everywhere), A7 (clickjacking headers + robots),
  and 2 of A8's 5 hardening items (cron secret header-only, login message
  whitelist). Ticked A6/A7/the 2 A8 items in `docs/site-review-2026-12-11.md`.
- No database changes this session.

## Waiting on Toby
- **A5, Supabase dashboard (code is done, these two settings aren't):**
  "Secure password change" (require recent sign-in before a password change) and
  minimum password length → 8, both in Authentication settings. I can't read or
  set these — no tool reaches that part of the dashboard.
- **Bonus find while checking the above:** the Supabase security advisor says
  "Leaked Password Protection" (checks new passwords against HaveIBeenPwned) is
  **disabled**. Not part of A5, but worth turning on at the same time.

## In progress — the real remaining work
Four branches, each one commit, still unreviewed and untested (no worktree
currently checked out for any of them — make one the same way as before:
`git worktree add -b <name> ../wt-<name> main`, junction `node_modules`, copy
`.env.local`, then `git merge main` inside it before testing, same as sec-app):

| Branch | True diff vs current main | Covers (from the Dec-11 review) |
|---|---|---|
| `wip/bugs` | 13 files, +598/-77 | C1 one night/weekend, C3, C4, C5 |
| `wip/money-flow` | 18 files, +368/-86 | B4 tick history, B7 load errors, B8 deleted games |
| `wip/perf` | 24 files, +1099/-969 | D1 fra1, D2 poster hash, D4 lazy charts, D6, D7, avatar shrink — big, review carefully |
| `wip/housekeeping` | 40 files, +73/-353 | H1 migration headers, H3 docs, G3 dead code |

Also still open from A8 (needs a DB migration, nobody's started it): locking
profile-photo URLs to our own storage, locking notification sign-up to real push
services, and requiring a player's own identity on activity-log entries.

## Investigated and closed out (nothing lost, nothing to do)
Toby said the other account had been generating "a long list of things to do" —
I audited every worktree and branch on disk to find out what's real:

- **17 branches/worktrees are already fully merged into `main`** (confirmed with
  `git rev-list --count main..<branch>` = 0 for each): `ios-install`,
  `leaderboards`, `live-spectator`, `fix/live-timer-add-player`, `navigation`,
  `og-images`, `perf` *(this one, not `wip/perf` above)*, `combined-post-game`,
  `test-games`, `feat/awards-night`, `host-tools`, `fix/money-save`,
  `notifications`, `payments`, `rivalries`, `wip/sec-db`, `feat/server-pages`.
  Their worktrees sit under `.claude/worktrees/` and as `../wt-*` siblings. **I
  didn't delete them** — flagging for you or the next session to confirm first,
  since it's 17 branches at once. Safe to `git worktree remove` each, then
  `git branch -d` the branch (plain `-d`, not `-D` — git itself will refuse if
  any turn out not to be fully merged, as a safety check).
- **One branch, `worktree-rls-players-game-records` (2 Dec, "enable RLS on
  players and game_records"), is obsolete.** I checked: the live database
  already has RLS on both tables (`relrowsecurity = true`, confirmed via SQL),
  shipped separately as `supabase/migrations/harden_players_game_records_rls.sql`
  on `main` (different commit, same fix). Safe to `git branch -D` (force, since
  it's not a fast-forward of the superseding commit) — nothing in it is missing
  from `main`.
- **~19 top-level `wt-*` folders are not git worktrees at all** — just leftover
  `node_modules` junctions (and one plain, non-git file copy, `wt-server-profile`,
  which I checked file-by-file: its one "unique" file,
  `WhatsAppSettlementButton.tsx`, was deliberately replaced by the poster-based
  WhatsApp share already on `main` — nothing of value). Debris from worktrees
  that were removed without `--force` (git won't delete a worktree dir with
  untracked files in it) or that never finished being set up. Safe to delete the
  whole folder for each: `wt-b6-schedule`, `wt-e1-signin`, `wt-e2-tests`,
  `wt-e3-qr`, `wt-f1-privacy`, `wt-fix-auto`, `wt-fix-pay`, `wt-fix-polls`,
  `wt-fix-ui`, `wt-g1-chart`, `wt-g2-polish`, `wt-g3-ci`, `wt-h1-wa`, `wt-h2-vr`,
  `wt-h3-pp`, `wt-pay`, `wt-poster`, `wt-results`, `wt-server-profile`.

**Bottom line for Toby:** the "long list" is mostly already shipped or dead
weight. The genuinely unfinished work is just the 4 branches in the table above,
plus the Supabase settings and the 3 leftover A8 items.

## Next steps (in order)
1. Toby: check/set the 3 Supabase dashboard settings above.
2. Review + merge `wip/bugs` and `wip/money-flow` (both moderate size).
3. Review + merge `wip/perf` carefully (big: server-loaded pages, caching).
4. Review + merge `wip/housekeeping` (mostly docs/dead-code, low risk).
5. Build the 3 remaining A8 items (needs a migration) once something else needs
   a DB change too, to batch it.
6. Clean up the merged branches/worktrees and the orphaned folders above, once
   Toby or a session confirms it's fine to do in bulk.
7. Designs for the visual review items (E1, E2, E4, E9, F1, C2, B9) — still need
   mockups before building, per the standing rule.

## Rules still in force
Ask before every push, every DB migration on production, and before the bulk
branch/folder cleanup above. Changelog entry with each release (done for
v2.12.0).

## Watch out
- `npm run check`'s build step can fail with a bogus `webpack bundle5.js`
  TypeError if `.next/cache` is stale (saw this today after merging) — not a
  real bug; `rm -rf .next/cache` and rebuild.
- Any WIP branch older than a day or two will show a huge, misleading
  `git diff main --stat` because it predates later merges to `main`. Always diff
  against `git merge-base main <branch>` instead, like the table above does, or
  just `git merge main` into the worktree before reading the diff.
