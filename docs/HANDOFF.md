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
  The drop-out alert (2.12.200) needs a look every minute, which Vercel's free plan can't do, so its
  timer is in the database: `docs/handoff/drop-out/README.md`.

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

## Working efficiently (don't burn Toby's usage)

The biggest cost by far is a long conversation: every message re-reads everything
said so far, so a session that's 80%+ full costs many times what the same request
costs fresh. Everything below exists to keep sessions short and sessions' own
output small.

- **One task per session.** When a piece of work ships (or is clearly blocked on
  Toby), stop there — don't pull the next item into the same conversation. Start
  a new session and type `/pickup`; the handover notes carry everything forward,
  so nothing is lost by switching.
- **Use `npm run check`, not individual commands.** It prints one PASS/FAIL line
  per step; only paste full tool output into the conversation when a step fails.
- **Don't drive the browser preview to prove something the automated checks
  already prove.** Screenshots and page-reads are expensive. Reach for them only
  when something looks wrong, or for a genuinely visual change (and even then,
  one check is usually enough — not a screenshot after every tweak).
- **Batch requests.** Several independent asks in one message ("do X, Y and Z,
  then ask me to push") cost one re-read of the conversation, not three.
- **Approve database prompts promptly.** Supabase's on-screen approval expires
  after 10 minutes; a missed prompt means redoing the round trip.
- **Default to Sonnet for the main session**, via the model picker in the app.
  Switch to Opus only for hard design work, security review, or tricky money
  logic — see rule 1 above for helper agents.
- **Keep `AGENTS.md` and this file short and current.** Both are read by every
  session and every helper agent, so stale or bloated content costs tokens on
  every single message, not just once.

## How work is done

- **Worktree per task:**
  `git worktree add -b <branch> ../wt-<name> main`, then
  `cmd //c mklink //J "..\wt-<name>\node_modules" "node_modules"` and
  copy `.env.local` into the worktree. Build with `npx next build --webpack`.
- **Checks before shipping:** `npm run check` runs vitest, eslint, the build and
  tsc and prints one PASS/FAIL line per step (`--skip-build` skips the slow
  build+tsc steps for a quick lint/test-only pass). Read only that summary —
  don't also run each tool separately and paste its full output into the
  conversation; that's the single biggest token cost of a work session.
  If tsc reports RouteContext errors, build first. After deleting routes,
  clear `.next/types` and `.next/dev/types`.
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
- `tv_screens` (Share to TV, 2.12.214): only the service role can read or write it. A TV's key and address are stored as
  hashes, and nothing is shown until a host connects it. `docs/handoff/share-to-tv/README.md`.
- `player_invites` (personal links, 2.12.198): only the service role can read or write it, and
  it holds a fingerprint of each link's code, never the code. A link works once, for a week, and
  never for an admin: they log in with a password. Opening one changes nothing, because WhatsApp
  opens links itself for the preview. Only the button on the page uses it up. Never log an
  `/in/<code>` address (`hideInviteCodes`).
- Players who came in with a link have a made-up email address (`src/lib/no-email.ts`). Check
  `hasNoRealEmail()` before showing anyone an email.
- `/api/keep-login` keeps iPhones logged in. It only ever renews the login the phone already
  has. Why it's needed is explained in `src/lib/keep-login.ts`.
- `rsvps.added_by` (2.12.199) says which host added an answer. Only the server can set it: a
  trigger blanks it whenever someone saves their own vote, so it can't be faked. Hosts go through
  `/api/admin/answers`, which never takes away a player's own vote.
- `night_changes` (2.12.200) notes who's gone in or out of a locked-in night. Only the server can read
  or write it, and it's emptied a week after the night. The database calls `/api/cron/drop-outs` with a
  key it made itself and keeps in Supabase's Vault. Nobody needs to see that key, so never print it.
- Admin checks happen on the server (`isAdminDb`) for every admin page and API route.
  Share images (`/api/share/*`) are public and show only names, nets and vote counts.
- Payment and vote status are readable without login on purpose (the public pages
  use them).
- **Accepted exception:** signed-out visitors can read `user_directory` (names,
  internal ids, who's admin, join dates, plus the admin's own payment handles).
  This is intentional, not a leak: `shared-data.ts` and the sign-up "name taken"
  check both read it while signed out, names are already public, and the admin's
  handles are there on purpose so people can pay them. Don't "fix" this by locking
  it down further — it would break sign-up and Home/Leaderboards. Supabase's
  Security Advisor will keep flagging it; that's expected.
- **Known, accepted advisor warnings:** the `SECURITY DEFINER` functions'
  admin-bypass checks are intentional (that's the point of them), and "leaked
  password protection" is a Supabase Auth setting gated behind the paid plan —
  not something to chase on the free tier.

## If the old account has already run out

In a terminal in the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\handoff-snapshot.ps1
```

This writes `docs/handoff/SNAPSHOT.md`: branches, worktrees, uncommitted files and
recent commits. Then open the new account and type `/pickup`. It reads the snapshot
and works out where things stood.
