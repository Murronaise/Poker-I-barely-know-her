# Build brief for helpers (read fully before starting)

You are implementing approved fixes in the Poker Tracker app (Next.js 16 App Router, React 19,
Tailwind v4, Supabase). The owner, Toby, approved the items in /home/claude/review/CONSOLIDATED.md
(the review list; your item IDs refer to it). The detailed specialist findings behind each item are
in /home/claude/review/{security,money,bugs,ux,performance,features,config}.md: read the entries
named in your item's [brackets] before coding.

## Where you work
- All code work happens on Toby's computer through the tool `mcp__remote-devices__device_bash`
  (load it with ToolSearch "select:mcp__remote-devices__device_bash" if needed). It is a Linux VM.
- Your own git worktree: `$HOME/work/wt-<name>` on branch `fix/<name>` (given in your task).
  ONLY edit files inside your worktree. Never touch `$HOME/work/pt`, other worktrees, or anything
  under `$HOME/mnt` (that is Toby's real project folder).
- Each device_bash call is a fresh shell (no cd carried over) and is limited to ~170 s.
- Edit files with python3 read-modify-write or careful heredocs/sed; never retype a whole file from
  a tool output that may be truncated. Read files with sed -n / grep in the worktree. A read-only
  copy of the original code is also at /home/claude/repo (cloud container, fast for grep/Read).
- Read `AGENTS.md` and, before using any Next.js API, the docs under `node_modules/next/dist/docs`
  (this Next 16 differs from older versions).

## Checks (run all before you finish; fix anything you broke)
1. Tests (fast): `cd $HOME/work/wt-<name> && node --experimental-strip-types --no-warnings --import ./scripts/node-test/register.mjs scripts/node-test/run.mjs`
   (a stand-in for vitest; supports describe/it/expect with common matchers, no vi.*). Add tests
   for any logic you change in src/lib (file name *.test.ts, `import { describe, it, expect } from "vitest"`).
2. Type check (~1-2 min, shared lock, may wait for others): `cd $HOME/work/wt-<name> && timeout 165 flock /tmp/pt-heavy.lock node node_modules/typescript/bin/tsc --noEmit -p .`
   If it times out waiting for the lock, run it again.
3. Lint ONLY the files you changed: `cd $HOME/work/wt-<name> && node node_modules/eslint/bin/eslint.js <files>` (0 problems).
A full `next build` is NOT possible here; be careful with server/client component boundaries,
'use client' and 'use server' rules, and route segment config, since the build will run later.

## Hard rules
- Do NOT touch the production database: no execute_sql writes, no apply_migration. Database
  changes go ONLY into new files in `supabase/migrations/` named `YYYYMMDD_<topic>.sql` (use 20261211)
  starting with a comment block: `-- STATUS: NOT YET APPLIED (needs Toby's approval)`, what it does
  in plain English, and that it is safe to re-run (use IF EXISTS / OR REPLACE / DROP POLICY IF EXISTS).
  You MAY run read-only catalog SELECTs (pg_policies, information_schema, pg_proc, storage.buckets)
  with mcp__Supabase__execute_sql on project xoieumkfbuslquqgkeox to see the live state. Never read
  personal data rows. Code that depends on a new migration must say so in your final report.
- No visual redesigns: keep the current look. Small necessary UI (a confirm dialog, a warning line,
  a native date input) is fine; use the app's existing components/styles.
- Don't edit src/lib/changelog.ts, package.json or package-lock.json (the lead does those).
- No network installs. No secrets. No test data. Don't push anything.
- Stay inside your assigned items; if you find something else, mention it in the report.
- Commit to your branch when done (small logical commits are fine), message ending with
  `Co-Authored-By: Claude <your model name> <noreply@anthropic.com>`.

## Final reply (short)
Branch name, commit list, which items are done / partly done / skipped (why), any migration files
and what code depends on them, check results (tests/tsc/eslint), and anything Toby must decide.
