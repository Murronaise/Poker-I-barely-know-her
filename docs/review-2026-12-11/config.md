# CFG: config, dependencies, PWA and repo hygiene audit

Read-only review of /home/claude/repo and the live Supabase project (catalog and advisor queries only). No builds, installs or writes.
Findings: 0 critical, 1 high, 3 medium, 5 low, 2 nice-to-have. The top items are the admin email in shipped code, the public user_directory view and the stale README and AUTH_SETUP docs.

### CFG-1 Admin identity is a hard-coded personal email shipped to the browser
- Severity: medium
- Size: S
- Confidence: confirmed
- Where: src/lib/auth.ts:12-16 (`ADMIN_EMAIL`, `isAdmin`), used by client UI gating per the file header. AUTH_SETUP.md section 2 describes it as a fallback.
- Problem: The admin's personal Gmail address is written into source that the browser downloads, and any code path that trusts `isAdmin(email)` treats that address as admin even if the database row is changed. It also means the project cannot be handed to another owner without a code change. Anyone reading the public bundle learns which address is the admin.
- Fix: Keep admin status only in `users.is_admin` (which `isAdminDb` already checks). Move the fallback to a server-only environment variable, and use only the database check on the server. Make the client gate read `is_admin` from the user's own row.

### CFG-2 user_directory view is readable by anonymous visitors and fails the security advisor
- Severity: medium
- Size: S
- Confidence: confirmed (view definition and grants read from the catalog; advisor ERROR `security_definer_view`)
- Where: Supabase view `public.user_directory`; migrations privacy_a_user_directory.sql and security_lock_user_directory_writes.sql
- Problem: The view runs with the owner's rights and has SELECT granted to `anon`, so a visitor with no login can list every player's user_id, player_name, is_admin and created_at. Payment handles are masked by each row's own `is_admin` flag, not by who is asking, so the admin's Revolut, Monzo and PayPal handles are visible to anyone who queries the view. This may be intended (the brief says payment status is public), but the handle exposure is not limited to players and the advisor flags it as an ERROR.
- Fix: Confirm with Toby whether anonymous access to the admin handles is wanted. If not, revoke SELECT from `anon` on the view, or move the handles to a separate view or a server route that checks the caller. Either way, add `security_invoker` or document the exception so the advisor's intent is recorded.

### CFG-3 Public app pages have no robots.txt or noindex
- Severity: low
- Size: S
- Confidence: likely
- Where: No src/app/robots.ts or sitemap exists. Root layout src/app/layout.tsx:29-64 sets no `robots`. Routes reachable without sign-in: /, /stats, /leaderboards, /rivals, /profile/[player], /recap/[year], /games/[id], /games/poll, /install.
- Problem: Nothing tells search engines to stay away. Pages that show player names, nets and results can be indexed and appear in search. Only /offline and the TV view set noindex. The site is described as private, so this is probably unwanted.
- Fix: Add src/app/robots.ts that disallows /api, /admin, /account and /login, and add `robots: { index: false, follow: false }` to the root layout metadata if the whole site should stay out of search. Remove the noindex only for pages that should be found.

### CFG-4 Security advisor still flags leaked-password protection and anonymous-callable SECURITY DEFINER functions
- Severity: low
- Size: S
- Confidence: confirmed (advisor WARN results)
- Where: Supabase auth settings; functions `public.current_user_is_admin()` (executable by anon and authenticated), `public.register_push_token(text,text)` and `public.register_web_push(text,text,text,text)` (executable by authenticated).
- Problem: Leaked-password protection is still off. The previous review ticked item 1.3 with a password-rule workaround, but the advisor still raises it. Separately, `current_user_is_admin` can be called by the anonymous role, and the two push-registration functions run with owner rights for any signed-in user. These are probably intended, but they are not locked down.
- Fix: Revoke EXECUTE from `anon` on `current_user_is_admin`. Confirm that the push-registration functions check `auth.uid()` internally, or move the writes behind a server route. Turn on leaked-password protection when the plan allows, and update the previous review's note to say the advisor is still open.

### CFG-5 README.md is the untouched create-next-app template
- Severity: low
- Size: S
- Confidence: confirmed
- Where: /home/claude/repo/README.md (whole file)
- Problem: It describes "app/page.tsx" and "yarn/pnpm/bun" setup and says nothing about Poker Tracker, Supabase or the environment variables needed to run it. Toby or a future developer would get no help from it.
- Fix: Replace it with a short page: what the app is, the required environment variables (names only), `npm run dev`, `npm test`, and a link to docs/HANDOFF.md.

### CFG-6 AUTH_SETUP.md contradicts the current privacy model
- Severity: low
- Size: S
- Confidence: confirmed
- Where: /home/claude/repo/AUTH_SETUP.md, "users" RLS bullet in section 1 (says "anyone can read"), section 2 (promote via email), and "Future Enhancements" (lists RSVP, which is built)
- Problem: The guide says anyone can read the `users` table, which privacy_b_lock_users.sql removed, and it still describes the email-based admin setup. A reader following it would recreate the leak fixed in the previous review (item 1.1).
- Fix: Update the RLS description to "each person reads only their own row, admins read all, and everyone else uses user_directory", point to the migration list, and delete the RSVP line from Future Enhancements.

### CFG-7 Migration folder does not match what the live database has recorded
- Severity: low
- Size: S
- Confidence: likely
- Where: supabase/migrations/ (27 files) against the live migration list (17 recorded versions)
- Problem: Ten files have no entry in the live migration history: create_users_table, create_games_tables, create_polls, create_site_visits, create_game_settlements, harden_rls, phase_a_settlement, phase_c_admin, phase_e_media, phase_e2_player_photos. The `users`, games and polls tables clearly exist, so those were applied some other way, probably the dashboard before tracking began. harden_rls.sql says it was never applied, which matches. Nothing in the folder says which were applied by hand.
- Fix: Add a one-line status to each file header ("applied 2026-xx via dashboard" or "not applied, superseded by X"). Remove or move harden_rls.sql once its replacement is confirmed.

### CFG-8 middleware.ts may be deprecated in Next 16
- Severity: low
- Size: S
- Confidence: likely (node_modules not present, so not verified against the installed Next 16.2.4)
- Where: src/middleware.ts
- Problem: Next.js 16 introduced proxy.ts as the replacement for middleware.ts. The file still works but may print a deprecation warning and could be removed in a later release.
- Fix: Check the Next 16.2.4 docs. If the rename is confirmed, rename the file to proxy.ts and change the export name to `proxy`.

### CFG-9 package.json has no "engines" field
- Severity: low
- Size: S
- Confidence: confirmed
- Where: /home/claude/repo/package.json; .github/workflows/checks.yml uses Node 22
- Problem: Nothing says which Node version the project needs. Vercel and CI can drift apart, and a Node 18 install would fail on Next 16 without a clear message.
- Fix: Add `"engines": { "node": ">=22" }` (or the version Vercel uses).

### CFG-10 Template SVGs left in public/
- Severity: nice-to-have
- Size: S
- Confidence: confirmed (zero references in src, public, docs or README)
- Where: public/file.svg, public/globe.svg, public/next.svg, public/vercel.svg, public/window.svg
- Problem: These are create-next-app leftovers and are served publicly for no reason.
- Fix: Delete the five files.

### CFG-11 Duplicate transitive package versions in the lockfile
- Severity: nice-to-have
- Size: S
- Confidence: confirmed (lockfile scan)
- Where: /home/claude/repo/package-lock.json (34 packages with more than one version, e.g. picomatch 2.3.2 / 4.0.4 / 4.0.7, lightningcss 1.32.0 / 1.33.0, postcss 8.4.31 / 8.5.34, minimatch 3.1.5 / 10.2.5)
- Problem: Most are harmless, since Next bundles its own postcss and eslint pulls older helpers. The lightningcss split is the one to watch, because Tailwind and the test tooling may be on different builds.
- Fix: Run `npm dedupe` in a branch, then check the build and tests. Leave it if nothing breaks.

## Checked and fine (no action)
- Dependencies: every direct dependency is imported in src (@supabase/ssr, supabase-js, framer-motion, lucide-react, next, qrcode, react-dom, recharts, sonner, web-push). No devDependency is used at runtime. package.json and the lockfile agree.
- tsconfig: `strict: true`. CI runs `tsc --noEmit`, vitest and eslint on every push and pull request (checks.yml). Consistent with the previous review's item 4.1.
- .gitignore: `.env*`, `*.pem`, `.vercel`, `.claude/settings.local.json` are ignored. No Firebase files exist in the repo; HANDOFF.md line 50 forbids committing google-services.json and firebase-adminsdk JSON, so the rule is recorded even though the ignore pattern is not in .gitignore. Adding those two patterns is cheap insurance.
- PWA manifest: name, short_name, start_url "/", display standalone, theme and background #0E1117, and 192, 512 and maskable 512 icons are all present and sized correctly. The maskable chip sits inside the safe zone. The apple-touch-icon is 180x180. The badge is a white-on-transparent glyph suitable for Android status bars.
- Service worker (public/sw.js): precache list, network-first navigations with offline fallback, waiting update flow and push/RSVP handlers are consistent with the comments and with ServiceWorkerRegistration.tsx. The offline page is noindexed.
- vercel.json: two crons, both on paths that exist under src/app/api/cron (not re-verified in detail).

## Top 3
1. CFG-1: the admin's personal email is hard-coded in shipped code and used as an admin fallback.
2. CFG-2: the user_directory view is readable by anonymous visitors and exposes admin payment handles and user ids; the security advisor reports it as an ERROR.
3. CFG-5 and CFG-6: README.md is the untouched template and AUTH_SETUP.md describes the old, public `users` table.
