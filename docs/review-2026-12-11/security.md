# Security, privacy and exploits review (SEC), 11 Dec 2026

**Summary 1:** One real hole: the **avatars storage bucket lets anyone on the internet, even someone who isn't signed in, upload, replace or delete any file**. That covers all 18 profile photos, and there are no size or file-type limits. The tightening in `harden_rls.sql` was never applied to the live database.
**Summary 2:** Second biggest: **9 of the 15 roster players have no account, and anyone can sign up as one of them, or rename their own account to one of those names**. That person then gets that player's payment and results notifications, can send "I've paid" claims in their name, and can change their profile photo. There is also no database rule on player names, so a trailing-space copy of a name ("Sam ") also receives the real player's notifications.
**Summary 3:** The rest is low or nice-to-have. Every API route checks the login (and admin status where needed) on the server, the service-role key never reaches the browser, there is no XSS sink, no open redirect and no committed secret, and previous fixes 1.1 (users table) and 1.2 (site_visits) are working on the live database.

Counts: high 1 · medium 1 · low 7 · nice-to-have 3

---

### SEC-1 Anyone (not even signed in) can delete or replace every player's profile photo
- Severity: high
- Size: S
- Confidence: confirmed (live `pg_policies` on `storage.objects` and `storage.buckets`)
- Where: Supabase Storage → bucket `avatars`. Live policies are `For full customization 1oj01fe_0..3` (SELECT/INSERT/UPDATE/DELETE, role **public** = including signed-out visitors, condition only `bucket_id = 'avatars'`), plus "Authenticated users can upload avatars". The bucket has `file_size_limit = null` and `allowed_mime_types = null`. Repo: `supabase/migrations/harden_rls.sql:177-224` was meant to replace these but was never applied (`harden_players_game_records_rls.sql` header says so, and it isn't in `list_migrations`).
- Problem: The public key that ships with the website is enough to list the bucket, delete all 18 avatar files, overwrite any of them with a different picture (the URL stays the same, so the new picture appears on every page, poster and share image), or upload unlimited files of any type and size into Toby's Supabase storage (cost, and hosting junk under his project's address). The size and type checks only run in the browser (`src/app/profile/[player]/ProfileClient.tsx:228-238`), so they're easy to skip. No signing in is needed.
- Fix: In Supabase SQL (as a reviewed migration): drop the four `For full customization 1oj01fe_*` policies. Keep public SELECT. Allow INSERT only `TO authenticated`. Limit UPDATE and DELETE to `owner_id = auth.uid()::text` or `public.current_user_is_admin()`. Set the bucket's `file_size_limit` to about 5 MB and `allowed_mime_types` to `image/jpeg, image/png, image/webp, image/gif`. Then delete the unused storage section from `harden_rls.sql`, or mark it superseded, so the repo matches the live database.

### SEC-2 Anyone can sign up as an existing player who has no account, or impersonate one who does
- Severity: medium
- Size: M
- Confidence: confirmed (live policies, indexes and code)
- Where: `public.users` UPDATE policy `users_update_own_non_admin_fields` (player_name is freely editable). `handle_new_auth_user()` takes player_name from signup metadata. The only rule is the unique index `users_player_name_lower_uniq` on `lower(player_name)`, with no format or trim check in the database. Name checks happen only in the browser (`src/lib/validation.ts`, `src/app/signup/page.tsx:79`, `src/app/account/page.tsx:183-214`). Names are matched to people in `src/lib/push-sends.ts:120-157` (`resolvePlayerUserIds`, which trims) and `src/lib/payment-claims.ts:131`. Player rows can be edited by their "owner" under `players_update_admin_or_owner`.
- Problem: Signup is open to anyone with the link, and 9 of the 15 roster players have no account yet. A stranger, or a friend messing around, can sign up as "Kai" (or rename their own account to "Kai" on the Account page). From then on the app treats them as Kai:
  - they get Kai's "You owe £x" reminders and "Toby paid you" notifications, which show his amounts;
  - they can tap "I've paid" on Kai's debts, which sends Toby a "Kai says they've paid" alert, and if Toby confirms it the debt is wiped;
  - they can change Kai's photo and title;
  - they appear as Kai on the polls.

  For players who do have accounts, the unique check can be dodged by setting the name directly through the database API with a trailing space ("Sam "). The notification matcher trims names, so the impersonator then gets Sam's notifications as well (claims are still blocked for that case). Names can also be any length or contain any characters, because the browser checks can be skipped.
- Fix:
  1. Add a database CHECK on `users.player_name` that copies `validatePlayerName`: trimmed, 2–24 characters, `^[A-Za-z0-9 _-]+$`, no doubled separators. Make the unique index `lower(btrim(player_name))`.
  2. Stop players changing `player_name` themselves once it's set. Do it with a trigger or a column-level REVOKE, and let the admin rename people (the admin already has merge/alias tools).
  3. When a new signup picks a name that is already on the roster (`players`/`games`), mark the account "pending link" until Toby approves it. At minimum, send Toby a push: "New account claims the name Kai".

### SEC-3 Any signed-in player can delete any game photo file; the photos bucket and table are unused but open
- Severity: low
- Size: S
- Confidence: confirmed
- Where: storage policy `game_photos_authed_delete` (any authenticated user, whole `game-photos` bucket), `game_photos_authed_insert` (any size, any type, no bucket limits), and table policy `game_photos_insert_authenticated` (allows `uploaded_by = NULL`, after which nobody but the admin can delete the row). Source: `supabase/migrations/phase_e_media.sql:20-45`. Nothing in `src/` uses `game-photos` or `game_photos` today, and there are 0 objects in it.
- Problem: The feature isn't in the app, but the doors are open. Any account (and signup is open, see SEC-2) can upload unlimited files of any type to a public bucket, or delete other people's photos once the feature exists.
- Fix: Until the feature is built, drop the INSERT and DELETE storage policies, or limit them to the admin. When it's built, scope DELETE to `owner_id = auth.uid()::text` or admin, set size and type limits on the bucket, and require `uploaded_by = auth.uid()` (not NULL) on the table.

### SEC-4 Players can change their account email to block a friend from signing up
- Severity: low
- Size: S
- Confidence: confirmed (policy + column grants + trigger); the effect on signup is inferred from the trigger code
- Where: `users` UPDATE is allowed on every column (column grants include `email`, `user_id`, `is_admin`). The policy pins only `user_id` and `is_admin`. `handle_new_auth_user()` inserts `email` with `ON CONFLICT (user_id) DO NOTHING`, which doesn't cover the `users_email_key` unique index. The code comment at `src/app/api/payments/claims/route.ts:97` already notes that email is editable.
- Problem: A player can set their own `users.email` to a friend's address. When that friend later signs up, the trigger hits the unique email rule and Supabase fails the signup with a "Database error saving new user" message. The player can also break their own account: the ~15 places that find "my row" use `.eq("email", user.email)`, e.g. `src/app/account/page.tsx:214`.
- Fix: `REVOKE UPDATE ON public.users FROM authenticated, anon;` then `GRANT UPDATE (player_name, revolut_handle, monzo_handle, paypal_handle, updated_at) ON public.users TO authenticated;`. This also gives `is_admin` and `user_id` a second guard beyond the policy. Longer term, look up "my row" by `user_id`, not email.

### SEC-5 Confirming a payment claim settles the whole debt, whatever amount was claimed; claims can also be spammed
- Severity: low
- Size: S
- Confidence: confirmed
- Where: RLS `payment_claims_insert_own` (doesn't check `amount_pence` or that anything is owed). `src/app/api/payments/claims/[id]/route.ts:65-77` (confirm inserts a full `game_settlements` row). `src/app/api/payments/claims/route.ts:94-129` (every claim pushes the admin).
- Problem: The API works out the right amount, but a player can skip it and insert a claim straight into the database for, say, £1 against a £50 debt. If Toby taps Confirm without reading the amount closely, the whole £50 is marked settled. Separately, a player can loop "I've paid" → withdraw → "I've paid" through the API and buzz Toby's phone each time.
- Fix: In the confirm handler, recompute what's owed (the same `computeLedger` call the POST uses) and refuse, or show a clear warning, if `claim.amountPence` differs. Better still, let only the server create claims: remove the INSERT policy and use the service client in `POST /api/payments/claims` after its checks. Add a "one admin push per player per game per hour" guard using `push_sends`.

### SEC-6 Toby's personal email is shipped in the website's public code
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `src/lib/auth.ts:12` (`ADMIN_EMAIL`), imported by 10 client components (`src/components/NavBar.tsx`, `src/lib/use-is-admin.ts`, `src/app/games/page.tsx`, `src/app/players/page.tsx`, etc.).
- Problem: Fix 1.1 hid everyone's email, but the admin's login email is in the JavaScript every visitor downloads. That makes Toby an easy target for phishing, password-reset spam and password guessing. It is also the master key for admin access in `isAdmin()`.
- Fix: For browser UI, decide "is admin" from `user_directory.is_admin` (or the `current_user_is_admin` RPC) for the signed-in user. Keep the email fallback server-only, e.g. read from a non-public env var in `isAdminDb`.

### SEC-7 Cron secret accepted in the URL and compared in a way that can leak it slowly
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `src/app/api/cron/poll-housekeeping/route.ts:63-81`, `src/app/api/cron/settlement-reminders/route.ts:64-82` (`?token=`, `provided !== expected`).
- Problem: Secrets in query strings end up in Vercel request logs, browser history and anything a link is pasted into. A plain `!==` comparison is not constant-time. That is hard to exploit over the internet, but it's the standard thing to avoid. The handling when the secret is missing is correct (it returns 500 and never runs). Vercel Cron already sends the `Authorization: Bearer` header, so the query option isn't needed.
- Fix: Drop the `?token=` fallback, compare with `crypto.timingSafeEqual` (same length check first), and move `requireCronAuth` into one shared helper.

### SEC-8 "Reset password" page lets an open session change the password without the current one
- Severity: low
- Size: S
- Confidence: confirmed (code); likely (whether Supabase's "secure password change" is off can't be seen from SQL)
- Where: `src/app/reset-password/page.tsx:30-35` (treats any existing session as a valid reset link), compared with `src/app/account/page.tsx:263-275`, which asks for the current password.
- Problem: Someone holding a friend's unlocked phone (signed in to the app) can open `/reset-password`, set a new password and lock the friend out. The re-check on the Account page doesn't help, because this page skips it. Password rules (8+ characters, letters and digits) are also only checked in the browser, and the advisor still reports leaked-password protection off (expected on the free plan).
- Fix: Only show the form after the `PASSWORD_RECOVERY` event, not for any session. In Supabase → Authentication → Providers → Email, turn on "Secure password change" and set the minimum password length to 8 with "letters and digits", so the server enforces it too.

### SEC-9 Missing security headers (clickjacking, sniffing, referrer)
- Severity: low
- Size: S
- Confidence: confirmed in code (`next.config.ts` only sets cache headers on `/sounds`, and `vercel.json` sets none). I couldn't fetch live headers because the review sandbox can't reach the site.
- Where: `next.config.ts:22-29`
- Problem: Another website can load the app invisibly in a frame and trick a signed-in Toby into tapping admin buttons (Confirm payment, Mark paid, Remind unpaid). There's also no `X-Content-Type-Options`, `Referrer-Policy` or `Permissions-Policy`. The main defence against cross-site form tricks today is the browser's SameSite=Lax login cookie, which is fine, but nothing else backs it up.
- Fix: Add to `headers()` for `/:path*`: `X-Frame-Options: DENY` (or CSP `frame-ancestors 'none'`; the TV page doesn't need framing), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`. A full CSP can come later; it's more work with Next's inline scripts.

### SEC-10 Player photo links are free text, and the server fetches them
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `players.avatar_url` (owner-editable, no check), fetched server-side by share images in `src/lib/og.tsx:94-121` (`loadAvatar`), and shown with a plain `<img>` in places (`src/components/PlayerAvatar.tsx:20`).
- Problem: A player, or an impersonator from SEC-2, can point their photo at any web address. Everyone who views a page then loads that address, which can log their IP addresses or show an unpleasant image. The share-image routes also make the Vercel server fetch it. Only PNG/JPEG under 1.5 MB is drawn and there's a 2.5 s timeout, so the server-fetch risk is small.
- Fix: Add a CHECK on `players.avatar_url`: NULL or starts with `https://xoieumkfbuslquqgkeox.supabase.co/storage/v1/object/public/avatars/` (or `https://ui-avatars.com/`). In `loadAvatar`, refuse anything else.

### SEC-11 Visit tracker can still be padded with fake visits through the API
- Severity: nice-to-have
- Size: S
- Confidence: confirmed
- Where: `src/app/api/track-visit/route.ts:16-40, 110-112`
- Problem: Fix 1.2 is working (no direct inserts; the live table has no INSERT policy). But the route itself takes any `path` from anyone, with only a per-server-instance limit of 60 a minute per IP, so a script can still fill Site Activity with junk. It also returns raw database error text. Visits (with emails and user agents) are kept forever.
- Fix: Only accept paths matching the app's real routes, or at least `^/[A-Za-z0-9/_\-.?=&%]*$`. Return a generic error. Add a monthly clean-up of visits older than about 6 months (can run on the existing daily cron).

### SEC-12 Web-push registration accepts any web address and can take over an existing subscription
- Severity: nice-to-have
- Size: S
- Confidence: confirmed
- Where: `public.register_web_push` (checks only `https://`; `ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id`)
- Problem: A signed-in user can register `https://anything` as a "phone". The server will then POST to that address whenever it sends that user a push, so the app's server can be pointed at arbitrary sites. Re-registering someone else's endpoint would move their notifications to the caller's account, but endpoints are secret, so in practice that's unlikely.
- Fix: Only allow known push hosts (`fcm.googleapis.com`, `*.push.apple.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`). On conflict, update only if `user_id` already matches or the row is older than a day.

### SEC-13 Small loose ends: forged audit entries, a fake message on the login page, no account deletion
- Severity: nice-to-have
- Size: S
- Confidence: confirmed
- Where: `audit_log_insert_authenticated` (allows `actor_id NULL` with any `actor_name`); `src/app/login/page.tsx:41-43` (shows any `?message=` text as a green success banner); no "delete my account" anywhere in `src/`.
- Problem:
  - Any account can write audit rows pretending to be Toby. Nothing displays the audit log today (`fetchRecentAudit` is unused), but it would mislead anyone who reads it later.
  - Anyone can send a link like `/login?message=Your account is locked, text 07…` and the site displays that text as an official green message.
  - Players can't remove their own account and data.
- Fix:
  - Require `actor_id = auth.uid()` (not NULL) on `audit_log` inserts.
  - Show only a fixed list of messages, using codes such as `?message=password-updated`.
  - Add a "Delete my account" button (server route with the service client: `auth.admin.deleteUser`; game history stays, since it's keyed by name).

---

## Checked and fine (no action)
- **API routes:**
  - Every admin route (`payments/payouts`, `payments/claims/[id]` PATCH, `polls/initialize-calendar`, `push/game-confirmed|game-settled|payment-reminder|vote-reminder`, `tv/link`) calls `getUser()` + `isAdminDb` on the server before doing anything.
  - The admin pages (`/admin`, merge, restore, test-games, payouts, visits) redirect non-admins on the server.
- **Tokens:** RSVP quick links (`src/lib/rsvp-action-token.ts`) and TV links (`src/lib/tv-token.ts`) are HMAC-signed, compared in constant time, and the RSVP ones expire (8 days at most). The TV feed strips food and chip data.
- **CSRF / open redirects:**
  - No GET route changes anything except the secret-gated crons.
  - POST routes need the SameSite=Lax login cookie.
  - `safeNext` (`src/lib/safe-next.ts`) and the service worker's `safePath` only allow same-site paths.
- **Browser exposure:** The service-role key is only read in server files and never under a `NEXT_PUBLIC_` name. No `dangerouslySetInnerHTML` or `innerHTML` anywhere. No secrets in the repo (`.env*` is git-ignored; scanned for JWTs, `sb_secret_`, private keys and webhooks).
- **Previous fixes:**
  - 1.1 is live: `users` RLS is own row or admin only.
  - `user_directory` shows payment handles only for admins, and anon/authenticated can only SELECT it. That also means an impersonator can't swap in their own PayPal handle.
  - 1.2 is live: `site_visits` has no INSERT policy.
  - Self-promotion to admin is blocked: the insert is pinned to `is_admin = false`, and the update check compares against the stored value.
- **Database rules:**
  - Games, game_players, settlements, polls, poll options, aliases and notes are admin-write only.
  - RSVPs and notification prefs are own-row only. Push tables have no direct access, only security-definer functions with `search_path` pinned.
  - `live_games` is readable by signed-in users only.
- **Advisors (security):** `user_directory` security-definer view (intended). `current_user_is_admin` executable by anon (harmless, returns false). The push register/unregister functions (intended). Leaked-password protection off (Pro-plan only, known).
- **Public pages:** Share images show names, nets and vote counts only. `calendar.ics` (8 events) shows dates, player counts, pots and a venue label containing a first name, with no addresses, emails or phone numbers. This matches the stated design.
