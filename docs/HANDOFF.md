# Handover guide (read this first in a new account or session)

This project is developed by Claude sessions working for Toby (host and admin of a
private home poker game). Work can move between two Claude accounts on the same
computer. Everything a new session needs is in the repo:

- this file: stable facts, rules and how to ship
- `docs/handoff/CURRENT.md`: where the last session stopped (written by `/handoff`)
- `docs/site-review-2026-12.md`: the to-do list (ticked = done)
- `src/lib/changelog.ts`: what has shipped, newest first

To move work between accounts: in the old account type `/handoff`, then in the new
account open this same folder and type `/pickup`. If the old account has already hit
its limit, run `scripts/handoff-snapshot.ps1` in a terminal instead (see the end).

## The project

- **App:** Poker Tracker, a Next.js 16 PWA (App Router, Tailwind v4, Framer Motion,
  Recharts, sonner) on Supabase. This Next.js differs from older ones: read
  `node_modules/next/dist/docs` before using Next APIs (see AGENTS.md).
- **Live:** https://poker-i-barely-know-her.vercel.app, deployed by Vercel on every
  push to `main`.
- **Repo:** github.com/Murronaise/Poker-I-barely-know-her, branch `main`.
- **Local folder:** `C:\Users\rebel\OneDrive\Desktop\Projects\Poker I barely know her\poker-tracker`.
  Both accounts use the same folder on the same disk, so uncommitted files are
  visible to both. Commit anyway; it's the safe record.
- **Database:** Supabase project `xoieumkfbuslquqgkeox`. Migrations live in
  `supabase/migrations/` (each one says whether it has been applied).
- **Secrets:** in `.env.local` (gitignored): NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET,
  REMINDER_WEBHOOK_URL, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
  `.env.local` points at the PRODUCTION database.
- **Crons** (`vercel.json`): poll-housekeeping daily at 08:00 UTC (auto-confirms dates
  with 4+ yes votes in the next 7 days); settlement-reminders on Mondays at 10:00 UTC.

## Rules (from Toby, all still in force)

1. **Mix models to save usage.** Delegate pieces to helper agents in git worktrees:
   Haiku for mechanical work, Sonnet for most coding, and Opus only for hard design or
   review. The main session reviews, merges, tests and ships. Run independent pieces
   in parallel.
2. **Changelog with every release.** Add a player-facing entry to
   `src/lib/changelog.ts` in the same push, bumping the version and marking admin
   tools `adminOnly: true`.
3. **Show designs before building.** For anything visual (share posters, new screens),
   render drafts, send them to Toby, and build only once he approves.
4. **Ask before:** every push to `main` (an explicit "push it"), applying any
   database change to production, deleting data, and sending real push notifications.
5. **Never** paste or type keys or passwords into websites (Toby does sign-ins).
   Never commit `.env*`, `google-services.json` or `*firebase-adminsdk*.json`. Never
   create test data in the live database.
6. **Plain English.** Toby isn't a developer: explain results simply, and end with a
   single clear question when a decision is his.
7. **Watch usage.** Before a big task, check the plan usage. At about 90% of the
   5-hour limit, finish the current step, then run `/handoff`.

## How work is done

- **Worktree per task:**
  `git worktree add -b <branch> ../wt-<name> main`, then
  `cmd //c mklink //J "..\wt-<name>\node_modules" "node_modules"` and
  copy `.env.local` into the worktree. Build with `npx next build --webpack`.
- **Checks before shipping:** `npx vitest run`, `npx eslint src` (0 problems),
  `npx next build --webpack`, then `npx tsc --noEmit -p .`. If tsc reports RouteContext
  errors, build first. After deleting routes, clear `.next/types` and `.next/dev/types`.
- **Local preview:** the production build on port 3200, via "poker-tracker-prod" in the
  PARENT folder's `.claude/launch.json` (`...\Poker I barely know her\.claude\launch.json`).
  The preview tool only finds it when the session's folder is that parent folder; it
  runs `npm --prefix poker-tracker run start`. Run `npx next build --webpack` in
  poker-tracker first, and restart the preview after each rebuild.
- **Ship:** merge into `main`, add the changelog entry, commit (ending
  `Co-Authored-By: Claude <model> <noreply@anthropic.com>`), then
  `GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never git push origin main`.
- **Confirm the deploy:** poll
  `https://api.github.com/repos/Murronaise/Poker-I-barely-know-her/commits/<sha>/status`
  until the description says "Deployment has completed", and check `.../check-runs`
  shows the GitHub "checks" workflow as success. Then curl the changed live pages.
- **Connectors:** the Supabase connector is per account. A new account must connect
  Supabase in its own Claude settings before it can run SQL or migrations.

## Privacy and security model (don't break it)

- `users`: RLS lets each person read only their own row; admins read all. Self-insert
  is pinned to `is_admin = false`.
- `user_directory` (security-definer view): user_id, player_name, is_admin,
  created_at, plus payment handles for admins. It is **read-only**: only SELECT is
  granted to anon and authenticated (fixed 11 Dec 2026).
- `site_visits`: inserted only by the service role (via /api/track-visit).
- Admin checks happen on the server (`isAdminDb`) for every admin page and API route.
  Share images (`/api/share/*`) are public and show only names, nets and vote counts.
- Payment and vote status are readable without login on purpose (the public pages
  use them).

## If the old account has already run out

In a terminal in the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\handoff-snapshot.ps1
```

This writes `docs/handoff/SNAPSHOT.md`: branches, worktrees, uncommitted files and
recent commits. Then open the new account and type `/pickup`. It reads the snapshot
and works out where things stood.
