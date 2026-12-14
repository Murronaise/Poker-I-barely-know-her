# Poker Tracker: consolidated review (11 December 2026)

## Summary
1. The app is in good shape. The money saved so far is right (all 9 games balance to the penny), every server action checks who you are, and last review's privacy fixes are working.
2. One real hole needs fixing now: anyone on the internet, signed in or not, can delete or replace every profile photo (A1). Next, anyone can sign up as one of the 9 players without an account and get that player's payment messages (A2).
3. The main money risks are in how games are saved. A save can be left half-finished (B1), and games that end after midnight get the next day's date (B2). Fix B2 before the New Year's Eve game.
4. On game night: auto-confirm can lock in two nights in one weekend (C1), the live table is hard to use on a phone (E9), and the settle-up buttons are tiny (E1).
5. The easiest speed win is one setting: run the server in Frankfurt, next to the database (D1). The easiest reach win: only 1 phone currently gets game alerts (F1).

## Suggested first releases
**Release 1: safety, before New Year (about 1 to 1.5 days)**
- A4: take a full export first, so there is a copy before any database change.
- A1: lock down photo storage. *Database change.*
- A2: lock player names. *Database change.*
- B2: correct game dates (late finishes, and the Edit date box).
- C1: auto-confirm only one night per weekend.
- D1: run the server in Frankfurt (one setting).

**Release 2: game night and money (about 1.5 days)**
- B1: all-or-nothing game save. *Database change.*
- B3 (quick step): warn before editing a game where someone has already paid.
- B4: keep a history of payment ticks.
- C2: a "Cancel game night" button.
- E1: bigger settle-up buttons. *Design first.*
- E2: confirm before End Game. *Design first.*

**Release 3: phones and reach (about 2 days)**
- E9: live table laid out for phones. *Design first.*
- C4 + F1: notifications that actually stick, and more phones getting them.
- E4: show "You owe £X" on Home.
- D2: instant share posters.
- D4: smaller first download (the chart part).
- F3: a "Copy WhatsApp reminder" button.

## How to read this list
- **Size:** S = under an hour, M = a few hours, L = a day or more.
- **Priority:** Must / Should / Nice.
- **DB:** "yes" means it changes the database's structure or rules, so you must approve it first.
- **Visual:** "yes" means it changes what people see, so I'll show you a design first.
- **(needs checking)** means a reviewer thought it likely but couldn't prove it.
- Brackets such as [SEC-1] link back to the original specialist reports.
- Tick a box to approve an item.

---

## A. Fix now (security and data safety)

- [x] **A1. Lock down the photo storage** · S · Must · DB: yes · Visual: no · [SEC-1, SEC-3; confirmed on the live database]
  Anyone, even without signing in, can delete or replace any of the 18 profile photos. Because the web address stays the same, a replaced photo shows up on every page and poster. They can also dump unlimited files of any type or size into your storage. The unused "game photos" folder lets any signed-in player do the same. Fix: only signed-in people can upload, only the photo's owner or you can replace or delete it, files are limited to 5 MB and images only, and the unused game-photos folder stays shut until that feature exists.

- [x] **A2. Stop people taking or changing player names** · M · Must · DB: yes · Visual: small (the name box on Account becomes "ask Toby to rename") · [SEC-2 parts 1-2, SEC-4, BUG-5]
  Anyone with the link can sign up as one of the 9 roster players who has no account, or rename themselves to someone else. From then on they get that person's "you owe £x" alerts and can press "I've paid" in their name. Honest renames are risky too: they silently cut a player off from their own history and balance. A player can also put a friend's email on their own account row, which then makes the friend's signup fail. Fix: the database enforces tidy, unique names (2-24 letters or numbers, no stray spaces), only you can rename a player once the name is set, and players can edit only their own payment handles.

- [x] **A3. Alert Toby when a new account claims an existing player** · S (alert) · Should · DB: no · Visual: small · [SEC-2 part 3, UX-11 part]
  Shipped (v2.12.27) — the "S (alert)" scope only, per I6's answer ("just alert, no approval gate"). `POST /api/signup/check-existing-player`, called after signup and after login, checks the account's locked player_name against `game_players` and pushes you an alert if it has existing history. Not the approval-step scope (holding the account as "waiting for Toby") — that was explicitly not what I6 asked for. The "Verified"/badge-rename part of this item was not touched; worth a separate look if still wanted.

- [x] **A4. Weekly backup and an "Export everything" button** · M · Must · DB: small (a private storage folder for the weekly copy; the download button alone needs none) · Visual: small · [FEAT-2, previous review 4.2]
  Shipped (v2.12.7): the Admin "Export everything" button (games, players, payments, polls) works now, no migration needed. The automatic weekly copy needs `supabase/migrations/20261212_backups_bucket.sql` applied to production first — not yet applied, held for Toby's go-ahead.

- [ ] **A5. The reset-password page can be misused on an unlocked phone** · S · Should · DB: no (one Supabase setting) · Visual: no · [SEC-8]
  Anyone holding a friend's phone, while it's signed in to the app, can open the reset-password page and set a new password without knowing the old one. Fix: show that form only when someone arrives from a real reset email. In Supabase settings, turn on "Secure password change" and the 8-character rule so the server enforces them as well (whether these are currently off needs checking).
  **Shipped in v2.12.0 (11 Dec 2026):** the page-side fix (only show the form from a real reset-email link) is live. **Still open:** the two Supabase dashboard settings ("Secure password change", 8-character rule) haven't been checked/turned on — needs Toby.

- [x] **A6. Take your email out of the public website code** · S · Should · DB: no · Visual: no · [SEC-6, CFG-1]
  Your personal email is written into the code every visitor downloads, which invites phishing and password-reset spam. It is also a back door: that email counts as admin whatever the database says. Fix: decide who is admin only from the admin flag on the account, and keep any email fallback in a hidden server setting. *The reports disagree on severity (SEC: low, CFG: medium). I've rated it Should.* Pairs well with D5.
  Shipped in v2.12.0 (11 Dec 2026). Every admin check in the code now reads only `users.is_admin`; no email is hard-coded anywhere.

- [x] **A7. Standard website protections, and keeping out of Google** · S · Should · DB: no · Visual: no · [SEC-9, CFG-3 (needs checking)]
  The site doesn't send the standard browser protections. So another website could show your app invisibly inside its own page and trick you into tapping admin buttons such as "Confirm payment". Also, nothing tells Google not to list pages showing players' names and results. Fix: add the standard protection settings, and add a "please don't index" rule if you want the site kept private (question I8).
  Shipped in v2.12.0 (11 Dec 2026).

- [ ] **A8. Small hardening batch** · M (all together) · Nice · DB: yes (the last three) · Visual: no · [SEC-7, SEC-13, SEC-10, SEC-12]
  Each of these is low risk:
  - [x] The scheduled jobs' password can be passed in the web address, which ends up in logs. Remove that option. *(shipped v2.12.0)*
  - [x] The login page shows any text from a link as an official green message. Allow only a fixed set of messages. *(shipped v2.12.0)*
  - [ ] Profile photo links can point to any website. Allow only your own storage. *(not started — needs a migration)*
  - [ ] Notification sign-up accepts any web address. Allow only real phone notification services. *(not started — needs a migration)*
  - [ ] Any signed-in player can write fake entries "as Toby" in the (currently unused) activity log. Require their own identity on every entry. *(not started — needs a migration)*

## B. Money and game-saving correctness

- [x] **B1. Make saving a game all-or-nothing** · M · Must · DB: yes (a new "save game" step in the database) · Visual: no · [MON-1, BUG-12; code checked: src/lib/games-db.ts:112-137]
  Saving or editing a game deletes all its players and then adds them back, as separate steps. If the phone loses signal in between, the game is left with nobody in it and drops out of every balance and leaderboard. From the History "Edit" screen there is no way back. A double-tap on End Game also runs two saves at once. Fix: one database step that either completes fully or changes nothing, and refuses to save unless buy-ins equal cash-outs to the penny. Grey out End Game while it is saving. *This hasn't happened yet. The reports disagree on severity (MON: high, BUG: medium). I've rated it Must because it is real money.*

- [x] **B2. Put games on the right date** · S · Must · DB: no · Visual: small (a date picker) · [MON-3, BUG-3, MON-4; code checked: LiveGameBoard.tsx:1094, games-db.ts:238-244]
  A game is dated when End Game is tapped, so a Saturday game that ends at 2am is saved as Sunday. This has already happened twice (the 29 Aug and 4 Dec games). A New Year's Eve game that finishes after midnight would count towards 2027 and change the Q4 champion. Separately, typing "05/12/2026" in the Edit box can store 12 May while the page shows 5 Dec. Fix: date games by their start time, and replace the free-text Edit date box with a date picker. Do this before 31 Dec, then correct the two existing games (question I10).

- [x] **B3. Editing a game after people have paid** · S (quick step) done / M (full fix) done, migration not yet applied · Should · DB: yes, for the full fix · Visual: small · [MON-2, SEC-5, MON-7 claim part]
  Quick-step shipped (v2.12.28): the Edit Game modal warns when anyone on the roster already has a tick on this game. (The claim-confirm half of that quick-step — refusing a payment-claim confirm if the claimed amount no longer matched — was removed along with the whole self-serve "I've paid" claim feature in G5 (v2.12.44), per Toby's I9 answer to remove rather than promote it; there's no claim concept left to go stale.)
  Full fix built 14 Dec (v2.12.52, worktree `wt-b3-payment-amounts`): `game_settlements` gets a new `settled_amount_pence` column (`supabase/migrations/20261214_game_settlements_amount.sql`, **NOT YET APPLIED** — needs a DB-change go-ahead) storing the signed amount a tick covered at the moment it was made. Marking paid now goes through `POST /api/settlements/mark-paid`, which computes that amount server-side from the authoritative game data (never trusts the client for it). The Payments tab now shows "Paid £X, now owes £Y more" instead of a plain "Paid" tick when a later edit to buy-ins/cash-outs makes the live amount no longer match what was actually paid. Until the migration is applied, every tick's stored amount reads back null and the page falls back to today's plain "Paid" behaviour — same fail-soft pattern as every other pending migration this session.

- [x] **B4. Keep a history of payment ticks, and confirm before un-ticking** · S · Should · DB: no · Visual: small · [MON-7]
  Tapping a green "Paid" button un-ticks the player straight away with no question asked, and nothing records who did it. "Reset settlement" wipes a whole game's ticks the same way. There are 33 ticks and 0 history entries. Fix: record every tick, un-tick and reset in the existing activity log, and ask "Un-mark Kai as paid?" before un-ticking.
  Shipped in v2.12.2 (12 Dec 2026).

- [x] **B5. Two phones on the live table can overwrite each other** · M · Should · DB: yes (the "save if unchanged" half) · Visual: small · [MON-5]
  Checked 13 Dec 2026: confirmed real — the existing pre-write conflict check and the actual write are two separate round trips, so the race is possible. Shipped the "only save if unchanged" half in v2.12.24 (`supabase/migrations/20261213_live_games_cas.sql`, not yet applied — inert until it is). Shipped the per-player-differences half in v2.12.29: the "Load latest / Keep mine" prompt now lists which players' buy-ins/cash-outs actually differ.

- [x] **B6. Replace Auto-Balance with "who's wrong?"** · M · Should · DB: no · Visual: yes · [MON-9, UX-3]
  Shipped (v2.12.18): the silent "Auto-Balance" chip-mismatch toast is now a "Who's wrong?" sheet listing every player's buy-in vs. cash-out, so the host can find and fix the real typo or missed rebuy. The even-split rescale is kept only as a de-emphasized last resort, with the result shown before it's applied.

- [x] **B7. Don't show wrong balances when the database has a hiccup** · M · Should · DB: no · Visual: small · [MON-8, BUG-7]
  If a read fails, some pages quietly fall back to the 6 old built-in games, or treat "couldn't load payments" as "nobody has paid". A player could then see themselves owing on every game since 2020. The weekly reminder job could nag about deleted games or miss real ones, and still report success. Fix: show "Couldn't load, tap to retry", don't keep the bad result for the rest of the visit, and make the reminder job stop on errors.
  Shipped in v2.12.2 (12 Dec 2026). Covers the account balance tile, the outstanding-balance strip, the settlement-reminders cron job, and (added during final review) the admin payouts page, which read the same fail-soft games/settlements fetch and would have shown wrong payout amounts on a hiccup — now throws into the existing "Couldn't load this page" error boundary instead.

- [x] **B8. Deleted games can still be reached** · S · Should · DB: no · Visual: small · [MON-11, BUG-4]
  Deleting a game hides it from the lists, but old WhatsApp links, alerts and share pictures still show it. People can also still press "I've paid", and you can still tick payments, against it. Fix: show "This game was deleted" with no pay buttons (you can still view it), and block share pictures and alerts for deleted games.
  Shipped in v2.12.2 (12 Dec 2026). The share-pictures/alerts half shipped earlier in this branch (`og-data.ts` returns no preview for a deleted game; `game-guards.ts` 404s any claim/payout/push against one). This commit finishes the page-UI half: the game's own page now shows a "This game was deleted" banner and hides the settle, "I've paid" and "Remind unpaid" controls — standings, payments history and admin edit/delete/restore still work.

- [x] **B9. Guard against a second or abandoned live game** · S-M · Should · DB: no · Visual: yes · [MON-10, UX-9]
  Shipped (v2.12.15): a "Join live game" banner on Games (mirrors Home's), "Start New Game" asks first if one's already live, and a new admin "Leftover Live Games" page to discard crashed/abandoned tables.

- [x] **B10. Keep the rebuy and bust log after the game** · M · Should · DB: yes · Visual: small · [MON-6]
  Shipped (v2.12.17): every finished game keeps its rebuy/bust/undo log, shown read-only on the game history page. Needs `supabase/migrations/20261213_game_events.sql` applied to production — not yet applied. Saved best-effort, after the real money-critical save, never blocking it. The "Most rebuys" award still estimates from final buy-in totals, not this log — flagged as an easy follow-up once there's real history to use.

- [ ] **B11. Pay-winners should net off what they owe you** · S · Nice · DB: no · Visual: yes · [MON-14]
  The Pay winners page shows what you owe each winner but ignores what that same person still owes you from another game. So you might pay out £30 and then chase them for £20. Fix: show "They owe you £20 on 5 Dec" on their card, with a "settle the difference" option.

- [ ] **B12. Make the stats agree (name merges, break-even nights)** · M · Nice · DB: no · Visual: no · [MON-12, BUG-6, MON-13, BUG-19]
  The Merge Names page says it combines names, but leaderboards, seasons and awards would still count "Tobby" and "Toby" as two people. No merges exist yet, so nothing is wrong today. A break-even night also counts as a "win" on leaderboards and badges but not in seasons, and the "In The Black" badge can disappear again. Fix: apply merges everywhere stats are worked out (or reword the page), and use one shared "win means more than £0" rule.

## C. Bugs

- [x] **C1. Auto-confirm can lock in two nights of the same weekend** · S · Must · DB: no · Visual: no · [BUG-1, BUG-26; code checked: src/lib/auto-confirm.ts:64-70]
  The daily 8am job confirms every night in the coming week that has 4 or more "yes" votes, one night at a time. People usually vote yes for both Friday and Saturday, so both get confirmed: two "Game on" alerts, two calendar entries and two "Poker tonight" reminders. That can happen even after you've confirmed one night yourself. Fix: one night per weekend. Skip weekends already confirmed, and pick the night with the most yes votes (for ties, see question I7). Also make a second "Game on" alert buzz rather than silently replacing the first.
  Shipped in v2.12.1 (12 Dec 2026). The "Game on" push already had no tag (so it never silently replaced a second alert) — nothing extra needed there.

- [x] **C2. There's no way to cancel a confirmed night** · M · Should · DB: no · Visual: yes · [BUG-2]
  Shipped (v2.12.20): long-press the calendar day → "Cancel this game night", with an optional "Game's off" alert. "Confirmed" turned out to be recorded in two independent places (a `push_sends` row, and separately `polls.status`/`confirmed_option_id`) — `cancelDate()` undoes both. No migration needed.

- [x] **C3. Reminder alerts: duplicates, and "maybe" voters missed** · S · Should · DB: no · Visual: no · [BUG-8, BUG-17]
  The Monday "Poker weekend coming up" reminder has no once-only guard, so a repeat run sends it to everyone twice. It also nags people who said no to every night. The game-day "Poker tonight" alert skips anyone who said "maybe", and an error while sending can lose that day's reminder for good. Fix: add a once-only guard, skip people who said no to everything, decide about maybes (question I12), and catch the sending error.
  Shipped in v2.12.1 (12 Dec 2026).

- [x] **C4. Notifications can say "On" when they aren't** · S-M · Should · DB: no · Visual: no · [BUG-9]
  If turning notifications on half-fails (weak signal, expired login), the switch still shows "On", but the server never saved that phone, so it gets nothing. Phones that change their notification address also drop out silently. This may be part of why only 1 phone is registered (F1). Fix: re-save the phone whenever the setting shows "On", and re-subscribe automatically when a phone changes its address.
  Shipped in v2.12.1 (12 Dec 2026).

- [x] **C5. Names with hyphens, underscores or capitals break profiles** · M · Should · DB: no · Visual: no · [BUG-10, BUG-18]
  Profile links turn "Jo-Jo" into "Jo Jo" (no games found) and "DJ" into "Dj". Uploading a photo on that profile then creates a duplicate roster player called "Dj". Name lookups also treat "_" as "any letter". Fix: find the real stored name from the link instead of rebuilding it, and match names exactly.
  Shipped in v2.12.1 (12 Dec 2026).

- [x] **C6. The live table won't reopen on bad signal (needs checking)** · M · Should · DB: no · Visual: small · [BUG-11, PERF-8]
  Shipped, scoped down (v2.12.21): the offline page now offers a direct "Resume live game" button and retries more aggressively. **Not done** — the backlog's "better still" idea: actually caching the live-table route's HTML/JS shell in the service worker so it renders fully offline. That's a bigger, riskier change to `public/sw.js`, deliberately left for Toby's input given its blast radius.

- [ ] **C7. Small behind-the-scenes fixes (one batch)** · M total · Nice · DB: yes (one small rule to prevent a duplicate yearly calendar) · Visual: no · [BUG-13, BUG-14, BUG-20, BUG-21]
  - Calendar set-up can't be repaired if the bank-holiday feed fails on the day.
  - The TV countdown uses the TV's own clock (needs checking).
  - A scheduled job has no time limit on one outside call, and mixes UK and international (UTC) dates in one place.
  - The calendar feed has small formatting faults that strict calendar apps dislike, and it grows forever.

## D. Speed

- [x] **D1. Run the server in Frankfurt, next to the database** · S · Must · DB: no · Visual: no · [PERF-9 + lead's check]
  Your database is in Frankfurt, but no server location is set, so Vercel most likely runs the app in Washington DC. That means every database question crosses the Atlantic and back (about 80-100 ms each, several per page, and about 9 on the game results page). Fix: set Vercel's function region to "fra1" (Frankfurt), which is a single setting. *PERF suggested London or Dublin, but Frankfurt is right because that's where the database is. Confirm the current region in the Vercel dashboard first.*
  Shipped in v2.12.3 (12 Dec 2026). Confirmed via the Supabase dashboard that the database region is `eu-central-1` (Frankfurt), matching `fra1`.

- [x] **D2. Make share posters instant** · S · Should · DB: no · Visual: no · [PERF-1]
  Each share asks for a brand-new poster, so the 4.5-6.5 second drawing runs every time instead of reusing the ready-made copy. Fix: tie the poster's web address to the game's contents, so the same game reuses the same picture and an edit makes a fresh one.
  Shipped in v2.12.3 (12 Dec 2026).

- [x] **D3. Faster poster drawing and smaller photos** · M · Should · DB: no · Visual: no · [PERF-2]
  Half-shipped in v2.12.3 (12 Dec 2026): photos shrunk to ~256px in the browser before upload (`src/lib/shrink-avatar.ts`). The font part finished today (v2.12.35): the 6 Geist/Geist Mono weights the OG cards and share posters actually use are now vendored as local TTF files (`src/lib/fonts/`, from the official `geist` npm package, OFL-1.1 licensed — see `LICENSE-geist.txt`) and read from disk via `loadLocalFonts()` (`src/lib/local-fonts.ts`), replacing the old `fetchGoogleFonts` HTTP call entirely (`src/lib/google-fonts.ts` deleted, nothing else used it). Verified live: built and ran the production server, fetched `/opengraph-image`, `/api/share/poll-poster` and `/api/share/poll`, confirmed 200s with no font-fallback warning in the server log, and visually checked both images render every weight correctly.

- [ ] **D4. Smaller first download for every page** · S (charts) / M (animations) · Should · DB: no · Visual: no · [PERF-4, PERF-3]
  The chart code (about 90 KB) loads on Home even though the chart sits below the fold on a phone, and the full animation code loads on every page, including log-in. Fix: load the charts only when needed. Then load the animation code in a slimmer way (that part needs checking: the size savings are estimates).
  Half-shipped in v2.12.3 (12 Dec 2026): the Recharts-based charts (lifetime profit, rivalry head-to-head) now lazy-load only when rendered, via `LazyLifetimeProfitChart`/`LazyRivalryChart`. The Framer Motion slimming wasn't touched by this branch and is still open.

- [x] **D5. Look up "who am I?" once per visit** · M · Should · DB: no · Visual: no · [PERF-5, PERF-10]
  Shipped (v2.12.23): the Home page's four separate "who's signed in" lookups (next-game hero, balance chip, stats-strip name, admin ledger tile) now share one resolve via a new `SignedInUserContext`, instead of each subscribing to auth changes independently. No visible behaviour change intended, purely fewer redundant lookups. `NavBar.tsx` deliberately left alone (different lifecycle, already had its own dedup fix). Combined with the already-existing JWT-local `getSignedInUser()` fix noted below, Home now resolves "who am I" once per visit.

- [x] **D6. Speed up the game results page** · S · Should · DB: no · Visual: no · [PERF-6]
  The page everyone opens from the WhatsApp link asks the database about 9 questions one after another. Fix: ask them together, and reuse the saved shared data. That cuts it to about 3 round trips.
  Shipped in v2.12.3 (12 Dec 2026): the game, signed-in user and shared cache load together, then the admin check, settlement records, pending claims, viewer keys, payment handles, admin note and the deleted-game check all run in parallel instead of one after another.

- [x] **D7. Minor speed tidy** · M · Nice · DB: no · Visual: no · [PERF-11, PERF-7]
  The Games, Players, Rivals and Recap pages still load the slow way (a blank placeholder first). The TV screen asks the server for updates every 2 seconds forever, even after the game ends. Fix: load those pages the same way as Home, and have the TV slow down once the game has ended.
  Shipped in v2.12.3 (12 Dec 2026).

## E. Ease of use (phone and accessibility)

*Quick wins*

- [x] **E1. Bigger settle-up buttons** · S · Must · DB: no · Visual: yes · [UX-2]
  Turns out this was already shipped in the 12 Dec session (v2.12.9, "Bigger, safer settle-up buttons") — the checkbox here was simply never ticked. Confirmed on re-check: "I've paid", Confirm, Mark Paid are already full-size (`min-h-10`/`min-h-11`, ~1cm) with readable text, Reject is already a separate, de-emphasized plain-text link well clear of Confirm (not a same-weight twin button), and confirming a payment already pops an "Undo" toast for 7 seconds. The one real gap found and fixed today (v2.12.33): the Revolut/Monzo/PayPal "Pay" buttons on the Account balance card and the game settle-up page were `text-[11px]`, one notch under the readable floor — bumped to `text-xs`. (Same stale-checkbox pattern hit F1 too — see below.)

- [x] **E2. Proper confirmations for big actions** · S (End Game) / M (all) · Should · DB: no · Visual: yes · [UX-4, UX-17, UX-16]
  Shipped, End Game scope (v2.12.13): End Game now shows a confirm sheet ("End the game and save? 6 players · pot £120.00") before finalizing; the old finalize logic was extracted into `finalizeGame()`, called only from the dialog. The wider M-scope (Lock in date, deletes, consistent everywhere) not extended to those yet.

- [x] **E3. Live table: Undo near your thumb, and clearer status** · S · Should · DB: no · Visual: yes · [UX-5, UX-21]
  Shipped (v2.12.19): bust/rebuy/reset Undo moved to a bottom-anchored banner near the thumb (8-10s), the sync-status pill is now tappable to show its explanation (phones have no hover for the old tooltip), settings/reset icons are bigger (matching the app's existing tap-target convention), and Reset now has its own Undo.

- [x] **E4. Show "You owe £X" on Home** · S · Should · DB: no · Visual: yes · [UX-8]
  Shipped (v2.12.11): a red "You owe £X" / green "You're owed £X" balance chip on Home, linking to the Account balance card.

- [x] **E5. Readable small text** · S (quick pass) done, M (whole site) done · Should · DB: no · Visual: yes · [UX-10]
  Quick-pass shipped (v2.12.31): brightened and resized the small/faint text that mattered (buy-in/cash-out/food labels, dates, "awaiting confirmation", live-table figures) across the money screens, games list and live table, to a 12px floor and a readable grey. M-pass shipped (v2.12.52): swept the rest of the site to the same floor — every arbitrary `text-[7-11px]` outside the already-fixed money/live-table files bumped to `text-xs` (12px) sitewide, and the genuinely faint greys (`text-white/20-35`) on real informational text bumped to `text-white/50`, matching the quick pass's own established convention. Left alone deliberately: decorative icon colours, disabled/cursor-not-allowed states, punctuation separators ("·", "/", "–", "→"), em-dash "no data" placeholders, the install guide's aria-hidden iOS/Android mockup graphics (`StepVisuals.tsx`), small fixed-size avatar-overflow badges ("+3" in a 20px circle), and the calendar day-cell's muted out-of-range date colours — all deliberate visual hierarchy, not readability bugs.

- [x] **E6. Honest messages when something fails to load** · S-M · Should · DB: no · Visual: small · [UX-12, UX-24, BUG-16, UX-19, BUG-25]
  Shipped (v2.12.35 today, plus two pieces already done earlier): Games/Players "No sessions found" checked directly — confirmed a non-issue, since neither page catches its own load error, so a real failure already throws into the root `error.tsx` crash page and never reaches that empty-state text. The calendar's "wrong year abroad" part was already fixed separately (works out "today" from UK time). The one real gap — the calendar silently treating a failed load as "no calendar"/zero votes, with nothing distinguishing it from a genuinely empty window — fixed today: added a `loadFailed` state (`PollsCalendarClient.tsx`) that shows the same "Couldn't load, tap to retry" notice used elsewhere in the app (`LoadErrorNotice`) instead of the empty state. Also added `src/app/global-error.tsx` — Next's root-layout crash boundary, which plain `error.tsx` can't catch — so a whole-app crash shows the same friendly "Hand Misdealt" message instead of a blank page or a raw stack trace; and the Account page's "run the Phase A migration" message (shown to any player if payment columns are somehow missing, not just Toby) is now a friendly "tell Toby if it keeps happening", with the real reason only logged to the console. Verified live: the calendar's normal render was re-checked in the browser after the change (no regression); the retry-notice path and the new crash page were verified by code review and a passing production build rather than a live simulated failure (triggering a real network failure or root-layout crash safely in a running instance wasn't practical).

- [x] **E7. Screen-reader and keyboard basics** · M · Should (form labels) done / Nice (the rest) done · DB: no · Visual: no · [UX-6, UX-22, UX-15, UX-20 keyboard part]
  Should-tier shipped (v2.12.32): every form label across the site (signup, login, forgot/reset password, account, create-game, new-poll, new-player, alias merge, avatar zoom, the game-history editor) is now linked to its input via `htmlFor`/`id`, so tapping a label focuses the box and a screen reader announces its real name. The live table's three per-player money boxes (buy-in, food, cash out) and the history editor's per-row equivalents now have an `aria-label` naming the player, so a screen reader says "Buy-in for Toby" instead of "buy-in" three times with no context.

  **Nice tier shipped (v2.12.47):** the three remaining items.
  - *Reduce motion:* the dashboard's auto-scrolling superlatives banner (`SuperlativesMarquee.tsx`) isn't Framer-driven — it's a manual `requestAnimationFrame` loop writing `transform`/`scrollLeft` directly — so the app-wide `MotionConfig reducedMotion="user"` (`MotionProvider.tsx`) never touched it. It now reads `prefers-reduced-motion` itself (checked once on mount, with a `change` listener) and skips starting the auto-scroll loop entirely when it's on; the width measurement that backs keyboard Home/End and drag wrap-around still runs, so manual drag and arrow-key scrolling are unaffected. The navbar's shimmering "POKER TRACKER" wordmark (`NavBar.tsx`) animates `backgroundPosition`, which Framer's `reducedMotion="user"` doesn't cover either (it only intercepts transform/layout props) — it now reads `useReducedMotion()` (the same Framer hook already used by `AwardsNight.tsx`, `LifetimeProfitChart.tsx`, `UnlockedAchievements.tsx` and `SeatDraw.tsx`) and renders a static `animate`/`transition` (i.e. no keyframes) when it's on, keeping the gradient text's look. Verified live: toggling a patched `prefers-reduced-motion` media query and remounting the marquee via client-side navigation showed its transform never changes (vs. visibly animating with the setting off); the logo was verified by code review plus the same patched-media-query technique, limited by Framer's `useReducedMotion` caching the preference once per page load rather than live-updating (a pre-existing library behaviour shared by the other four components already using it, not something new here).
  - *Chart text descriptions:* none of the three Recharts charts (`LifetimeProfitChart.tsx`'s lifetime-profit chip stack, `StatsClient.tsx`'s pot-per-session bars, `RivalryChart.tsx`'s head-to-head line chart) had any text standing in for what a sighted user reads at a glance. Recharts 3.8.1 already defaults `accessibilityLayer` to `true` (per-datapoint keyboard nav/announcements), so the gap was a higher-level summary; added a concise `sr-only` sentence to each — e.g. "Bar chart of lifetime profit for 9 players, ranging from −£77.61 (Tristan) to +£64.53 (Toby)" and "Line chart of cumulative profit for Kai and Toby across 7 shared games. Toby currently leads by £15.61" — computed from the same data the chart already renders, not restating the heading. The "Volume by Player" list on the Stats page was checked and left alone: it's an accessible list of links with real text (name, amount, percentage) already, not a bare chart. Verified live on `/stats` and `/rivals` with `get_page_text`/`find`.
  - *Create Game player picker keyboard support:* the player chips in `src/app/games/create/page.tsx` were `<div onClick>` — not focusable, not operable with Enter/Space, no focus ring, and no selected-state exposed to assistive tech. Changed to real `<button type="button">` elements with `aria-pressed` (a multi-select toggle, not single-selection, so `aria-pressed` fits better than `aria-selected`), an `aria-label` including the win-rate badge text, and the app's standard `focus-visible:ring-2 focus-visible:ring-[#39FF14]/60` ring (matching `SuperlativesMarquee.tsx`'s scroller). There's no drag/reorder on this picker, so no mouse-only behaviour was left behind. Not live-verified in the browser: `/games/create` requires sign-in and redirected to `/login?message=login-required` in the signed-out preview session; verified by code review and a clean `npm run check` (tsc/eslint/build) instead.

- [x] **E8. Wording and small layout tidy** · S · Nice · DB: no · Visual: yes (wording) · [UX-18, UX-27, UX-13, UX-14]
  Shipped (v2.12.37): the bottom tab bar's mobile "Home" tab is now "Dashboard", matching the name used everywhere else. The Leaderboards page now shows a small "LEADERBOARDS" eyebrow above the big category name (The Rich List, Money Printer, etc.) so the page always identifies itself — previously the word "Leaderboards" appeared nowhere on the page itself, only in the nav. "What's New" (the nav link) and "Changelog" (the page's own heading and browser-tab title) are now the same name throughout. Account's "Member Since" date now uses UK format (day before month) instead of US. "Rebuyed" (an odd made-up word in the live game's activity log) is now "rebought", matching the wording already used in its own undo-toast. "Sess" (an abbreviation on the Leaderboards podium cards) is now "games". "Total Volume"/"Volume Breakdown" (trading jargon for "money bought into games") are now "Total Pot"/"Pot Breakdown", reusing the app's own existing "Biggest Pot" vocabulary. Checked the "category bar/back-link slide behind the top bar" sub-issue specifically on a real mobile viewport, scrolling through — confirmed it was already correct (the category switcher's `sticky top-[60px]` already accounts for the top bar's height); no change needed there. Verified every change live on both mobile and desktop viewports after tracking down a stale-static-export issue in my own test server (a `next build` had reused an old prerendered `index.html` from before these edits — fixed by a clean rebuild, not a bug in the shipped code).

*Bigger changes*

- [x] **E9. Redesign the live table for phones** · M-L · Must · DB: no · Visual: yes (design first) · [UX-1, UX-23]
  Shipped (v2.12.12): timer/log collapse into a toggle strip below `xl`, a sticky bottom bar (In/Out totals + End Game + MobileActionBar), roster-header "More" menu (seats/chips/add player/cast), cashed-out players collapse to a one-line row, and rebuy chip presets now derive from the night's actual buy-in. H5 (splitting the live-table code into smaller files) not done alongside it — still open, Should-tier, Nice to pair with a future change here.

- [x] **E10. Rework calendar voting** · M · Should · DB: no · Visual: yes · [UX-7]
  Shipped (v2.12.38): tapping a day now opens a small sheet with a Yes/Maybe/No picker (matching Home's RSVP buttons — `MeDashboard.tsx`'s `NextGameCard`), the full list of who's in/maybe/out with avatars, and (admin) Confirm this date/Cancel this game night — replacing both the "tap always means yes" behaviour and the hidden long-press gesture in one move, since both problems shared the same fix (tap a day → see everything, choose anything). Voting now shows a 6-second "Undo" toast (same pattern as `PaymentClaimControl.tsx`/`LiveGameBoard.tsx`'s `showUndoBanner`) instead of silently committing. A small always-visible legend above the calendar explains the day colours (green = you're in, yellow = maybe, red = you said no, grey = no response yet, plus the confirmed-lock icon) — bank holidays are now marked with a small star icon instead of overloading the colour, so the legend's 4 colours keep one meaning each. Only the next 3 months show by default, with a "Show the next 3 months too" button to reach the rest of the rolling 6-month window (a `?date=` link from a notification still auto-expands to whichever month it needs). Every day cell now has a full `aria-label` ("Friday, 18 December 2026, you're in", "Saturday, 19 December 2026, no response yet") instead of a bare day number.

- [x] **E11. Smoother sign-up and log-in** · M · Should · DB: no · Visual: yes · [UX-11, UX-25]
  Shipped (v2.12.30): signup now lands on the account page (so the Welcome card actually shows), "already taken" tells you to ask Toby if it's really you, a soft "Did you mean 'Toby'?" nudge fires on a near-miss typo of an existing name (never blocking, suppressed once there's already an exact match), and both signup and login got a password show/hide eye button plus a name-field autocomplete fix so phones stop suggesting an email address there.

  Pairs with A2 and A3 (both already shipped).

## F. New features

- [x] **F1. Get more phones receiving game alerts** · S · Must · DB: no · Visual: yes · [FEAT-1, UX-26]
  Shipped in v2.12.8 (13 Dec 2026): a dismissible "Turn on game alerts" card on Home for signed-in players who don't have alerts on yet (hidden once on/denied/dismissed), with inline iPhone home-screen steps, and an "Alerts on: X of Y players" line on Admin (expandable to the per-player list). The checkbox here was never ticked when it shipped — found and fixed while reviewing this item fresh. Also fixed in v2.12.34: the admin count only checked the website/home-screen registration, not the phone app's own registration, so an app-only player undercounted as "off".

- [x] **F2. A "Tonight" card for the host** · M · Should · DB: no · Visual: yes · [FEAT-3; replaces previous review 5.5]
  Shipped (v2.12.22): the admin Home "Game" card now recognizes a confirmed game day — shows tonight's time, "N in / N haven't answered", an avatar row, and a "Start game with these players" button that deep-links to Create Game with those names pre-ticked. No stored venue to show (never recorded, client-only preference) so the card doesn't claim one. The "in" count/avatars are narrowed to players reachable by push (a pre-existing trade-off in `selectGameDayGroups`, not new here).

- [x] **F3. A "Copy WhatsApp reminder" button for unpaid players** · S · Should · DB: no · Visual: small · [FEAT-5]
  Shipped (v2.12.10): a WhatsApp chase-message button, matching the existing vote reminder's pattern.

- [x] **F4. One-tap RSVP link for iPhones** · S-M · Should · DB: no · Visual: yes · [FEAT-4]
  Shipped (v2.12.26). `/rsvp/[token]` — a personal, tamper-proof link (reuses the existing signed RSVP token and `/api/rsvp/quick`), no log-in needed, big In/Out buttons. Reminder pushes now point there on web/iPhone; works pasted into WhatsApp too.

- [x] **F5. Alert Toby when a scheduled job fails** · S · Should · DB: no · Visual: small · [FEAT-13; previous review 4.3]
  Shipped (v2.12.14): a push alert if a scheduled job (auto-confirm, settlement reminders, weekly backup) fails, and a new "Scheduled Jobs" card on Admin showing last-run status. Needs `supabase/migrations/20261213_cron_runs.sql` applied to production — not yet applied.

- [x] **F6. Next-game card: faces and "Add to my calendar"** · S · Nice · DB: no · Visual: yes · [FEAT-9, FEAT-10]
  Shipped (v2.12.38): the Home next-game card now shows an overlapping row of yes-voters' avatars (reusing the same face-stack pattern as the admin "Tonight" card), and a new "Add to my calendar" button links to the existing `/api/calendar.ics` feed. Added the same avatar row and calendar button to the Me tab's next-game card on Account. The feed is public (no token/session needed), so the link just points straight at `/api/calendar.ics`.

- [x] **F7. An "After the game" checklist for the host** · M · Nice · DB: no · Visual: yes · [FEAT-14]
  After a game, the jobs (check results, share the poster, tick payments, chase unpaid players, pay winners) live in five different places. Fix: a checklist card at the top of the game page that ticks itself from data the app already has.
  **Shipped (v2.12.45):** new `AfterGameChecklist.tsx`, rendered at the top of `GameHistoryDetails.tsx`'s admin view (same `userIsAdmin` gate already used for the "Copy WhatsApp reminder"/poster buttons on this page), 4 rows instead of the backlog's 5 — "chase unpaid players" was merged into "tick payments" rather than kept separate, since both are driven by the exact same boolean (`unpaidCount === 0`) and a second row for the identical condition would just be noise; the merged row shows as an actionable "N players still owe — chase them" when there's a gap, with that unticked state itself clickable (switches to the Payments tab and fires the existing `copyWhatsAppReminder()` — the same action the standalone button already performs). Three rows tick themselves purely from data already loaded for this page, no new queries: **results checked** reads `game.chipDiscrepancyPence` (confirmed this flag already exists from the 12 Dec chip-discrepancy work) — ticked when there's no mismatch, flagged and clickable (jumps to Standings, where the existing yellow discrepancy note already renders) when there is one; **payments collected** reuses the page's existing `unpaidRows`/`unpaidCount` derivation over the incoming `settlements` array; **winners paid** is a new one-line derivation, `payouts.every(p => settledPlayers.has(p.to.toLowerCase()))`, over the already-loaded outgoing `payouts` array and `settledPlayersList` — same settled-check the existing `SettlementSettleButton` instances already use, just aggregated. The fourth row, **share the poster**, genuinely cannot be derived from existing data — checked and there is no `shared_at`/`poster_shared`/`share_count` column or field anywhere tracking whether the share button was ever used — so it's a plain local `useState` checkbox with no persistence, resetting every page load. Went with that over a `localStorage`-backed "the button was clicked" flag (the other option considered) for two reasons: it's simpler (no new storage key, no game-id-keyed cleanup), and it's not meaningfully more honest anyway — "the button was clicked" isn't the same claim as "the poster was actually shared" (the share sheet could still be cancelled), so a localStorage flag would just be a different-looking guess dressed up as tracked data. A manual tick that's visibly manual is the more honest choice. Same precedent as H7's "Pre-game check" card. Show/hide: the card only renders when at least one of the three *data-backed* rows is actually outstanding (chip discrepancy flagged, unpaid incoming rows, or unpaid payouts) — deliberately NOT gated on the un-persisted poster checkbox, since that row always starts unticked on every fresh load and would otherwise keep the card showing on every single visit to every game, including ones settled months ago. The card is also suppressed entirely on a soft-deleted game (payments are locked there already; nothing on the checklist is actionable). Verified: `npm run check` green (vitest/eslint/`next build --webpack`/tsc). Live-verified signed out against a real settled game at both desktop and 375px widths — page renders correctly with the card absent (as expected, it's admin-gated) and no new console/server errors (one pre-existing, unrelated "unknown error fetching the script" console message was confirmed to appear on the home page too, before this change). The admin-only rendering itself, and the four rows' click-through behaviour, were verified by code review only — this session doesn't sign in as the real admin account (per `docs/HANDOFF.md`).

- [ ] **F8. "Delete my account" for players** · S-M · Nice · DB: no · Visual: small · [SEC-13]
  Players can't remove their own account. Fix: a button on Account. Game history stays, because it is stored by name.

- [x] **F9. Banter extras (pick any)** · S-M each · Nice · DB: no · Visual: yes · [FEAT-17, FEAT-7, FEAT-11]
  - ~~A share picture for a rivalry ("You vs Kai").~~
    **Shipped (v2.12.50):** `GET /api/share/rivalry?a=<name>&b=<name>`, a 1200x630 share card (real `next/og` pieces — `OgFrame`/`Avatar`/`StatTile`, vendored local fonts — not the mockup's raw CSS), with a "Share" button on `/rivals`'s Face-off card reusing `ShareAwardsButton.tsx`'s navigator.share pattern. Gated on the same `MIN_SHARED_GAMES_FOR_RIVAL` (3) threshold the profile page's rivalry picks already use. See `docs/handoff/CURRENT.md` for the full write-up.
  - ~~Three "story of the night" lines on the results screen and poster: first out, most rebuys, biggest comeback. This needs B10.~~
    **Built (v2.12.50), but needs B10's migration applied before it shows anything**: `src/lib/story-of-night.ts` derives all three lines from the event log (first out = earliest bust + minutes from session start; most rebuys = a real per-player count from the log, not the buy-in estimate `awards.ts` uses; biggest comeback = swing from `-(cumulative invested)` to the real final net, only counted past a £5 threshold — see that file's comments for the full reasoning). Shown on the game history page and the results poster, each line independently omitted when it doesn't apply. **`supabase/migrations/20261213_game_events.sql` is still NOT applied to production as of this writing — until it is, every game shows none of these three lines.** See `docs/handoff/CURRENT.md` for the full write-up, including a poster canvas-height bug found and fixed while verifying this live.
  - ~~A "Hall of records" card: biggest pot, longest game, biggest single-night win.~~
    **Shipped (v2.12.43):** a "Hall of Records" section on the Stats page (`src/app/stats/StatsClient.tsx`), below the existing Biggest/Smallest Pot row — three cards (Biggest Pot, Longest Game, Biggest Single-Night Win), each linking to that session's history page. Longest Game parses the stored duration label via a newly-exported `parseDurationMinutes` (`src/lib/format.ts`, was already there as a private helper inside `formatDuration`). Biggest Single-Night Win scans every (game, player) pair for the best single-session `cashOut - buyIn`, not a lifetime total. Verified live on desktop and mobile.

- [ ] **F10. A season wrap each quarter, and check that 2027 works** · S (check) / M (wrap) · Should (check) / Nice (wrap) · DB: no · Visual: yes · [FEAT-20]
  Awards night was built for 2026. Before 1 January, check that the recap, awards and seasons move into 2027 without code changes (needs checking). Later, reuse the awards for a quarterly "Season wrap" alert.
  **Checked 13 Dec 2026 (the "check" half only — the quarterly wrap alert is still not built):** read `src/lib/seasons.ts`, `src/lib/format.ts`'s `calendarDateFromInstant`, `leaderboards/page.tsx`, `recap/[year]/page.tsx`, `api/share/awards/[year]/route.tsx`, and the bank-holiday/calendar-poll generator. No hardcoded year anywhere in actual logic (only in a few comments/examples) — every "today"/"current season"/"available years" computation is derived from the real `new Date()` at call time, consistently anchored to UK time via the same `Intl.DateTimeFormat("en-GB", {timeZone: "Europe/London"})` pattern E6 already applied elsewhere, and the list of selectable years on Leaderboards is built from actual game data, not a fixed array. This should roll into 2027 with no code changes.

## G. Remove or simplify

- [x] **G1. Remove weekend-by-weekend polls (if no longer used)** · M · Should · DB: no · Visual: small · [FEAT-15]
  **Shipped (v2.12.46):** I1 confirmed only the Yearly Calendar is used now, so removed the two old poll pages — `/games/poll/new` (the weekend-poll create form + its admin layout gate) and `/games/poll/[id]` (the per-weekend vote/confirm/reopen/repoll/delete page) — about 1,100 lines total. In `src/lib/polls.ts`, deleted the two helpers that only that form used (`weekendDays`, `isFirstOrLastWeekend`); kept everything else in there, including `fridayOf`, `firstFridayOfMonth`/`lastFridayOfMonth`, `upcomingFirstAndLastWeekends`, `nextMonthlyBoundaryPair` and `currentOrNextBoundaryPair` — all of these turned out to still be load-bearing for the Yearly Calendar (the reminder sender's "soonest upcoming first/last weekend" lookup, and the calendar's own "upcoming weekend leader" banner), not leftover weekend-poll code as first assumed. Trimmed the daily `poll-housekeeping` cron: removed `runHousekeeping`, the old per-weekend "verdict pass" that confirmed/cancelled individual weekend polls by tallying votes against a 7-day window — it explicitly skipped the Yearly Calendar's own poll already, so nothing else in that route changed (auto-confirm, the weekend reminder, and the game-day reminder all stay exactly as they were). The share-image routes, `poll-og-data.ts`/`poll-poster-ui.tsx` and `rsvp-reminders.ts` were all investigated and left untouched — they already work generically off any open/confirmed poll row (or, for `rsvp-reminders.ts`, specifically off the Yearly Calendar poll), not off weekend-specific helpers, so they serve the new system as-is; `rsvp-reminders.ts` in particular has its own New-Year-boundary test coverage (added this session by a different pass) confirming it's calendar-system code, not old-poll code. The Admin "Poll" card no longer says "No open poll" — `PollCard` now reads the same next-date/yes-count tile the WhatsApp poster uses (`fetchPollTiles`), instead of querying the old `polls` table directly, and the Admin tools grid's "New Poll" shortcut is gone (creating a poll is no longer a separate step — everything happens on `/games/poll` itself). Old poll/option/rsvp rows from the weekend-poll era are untouched in the database; `create_polls.sql` got a `-- STATUS UPDATE` note explaining the tables are still fully in use by the Yearly Calendar and flagging `parent_poll_id` as the one column now unused by any surviving code path — no table or column dropped.

- [ ] **G2. Remove "this phone only" leftovers** · M · Should · DB: no · Visual: no · [FEAT-16, BUG-15]
  Early prototype code still stores some players and "deleted games" on a single phone. So a player added on one phone can appear only on that phone. A game you delete on your phone and restore from your laptop stays hidden on the phone, which makes numbers differ between pages. Fix: use the database as the only source.
  Checked 13 Dec 2026: largely already superseded. Deleting a real game already goes through the DB `deleted_games` table (`soft-delete-db.ts`), not localStorage — `local-store.ts`'s own comments confirm this, and its localStorage delete/patch overlay only still applies to the 4 hardcoded seed games as an offline-Supabase-unreachable fallback (their `seed_historical_games.sql` migration is applied, so the DB copy wins whenever Supabase is reachable, i.e. normally). Adding a player (`players/new/page.tsx`) already tries a real DB insert first and only falls back to localStorage when that's rejected (RLS: only admins can write `players`) — explicitly surfaced to the user ("added locally — saved to this browser"), not a silent divergence. `PlayersClient.tsx`'s local-player delete button is scoped to `isLocal === true` rows only (never a real DB row). Nothing left that looks like an accidental cross-device bug; what remains is deliberate, narrow, and already honest with the user. Not marking closed outright since "several unused helper functions" (G3) and this item share the same "is there a leftover `local-store.ts` call site nobody re-checked" flavor — worth a second pair of eyes, but no fix built this round.

- [ ] **G3. Delete dead code and template files** · S · Nice · DB: no · Visual: no · [BUG-24, CFG-10]
  Two unused banner components, several unused helper functions and five leftover starter-template images.
  Checked 13 Dec 2026: the two specific, checkable claims are already gone — no leftover starter-template images in `public/` (only real app icons), and every `*Banner*` component (`TestGameBanner`, `YearlyRecapBanner`, plus today's new `UndoBanner`) has a real caller. "Several unused helper functions" is unverified either way — finding those safely needs a proper dead-code tool (none installed; grep alone risks false positives on dynamic/re-exported usage), not worth installing one for a Nice-tier item. Left open for that reason, not because nothing was checked.

- [x] **G4. Tidy the Admin page and Site Activity** · S-M · Nice · DB: no · Visual: yes · [FEAT-18, FEAT-19, SEC-11, PERF-12]
  **Shipped (v2.12.38):** checked all four sub-points against current code before building. Two were already done before this round: the Admin page already groups its 8 tools into "Game night" and "Tools" (not the backlog's exact Game night/People/More split, but the real problem — an ungrouped flat list — was already solved, so left as-is); the fake-visit path check already rejected anything not starting with "/" or over 300 chars, and already filtered bot/localhost traffic. Built the two real gaps: (1) `/api/cron/visit-cleanup` (registered in `vercel.json`, Sundays 03:00 UTC) deletes `site_visits` rows older than 6 months — analytics-log rows only, never game/player/payment data. (2) `/api/track-visit` now also rejects paths with HTML/control/path-traversal characters and paths whose first segment isn't one of this app's real top-level routes (a small named allowlist in the route file, one entry per `src/app/<name>/page.tsx`), so a POST of a fabricated path like `/totally-made-up-garbage-xyz` is now refused instead of stored. (3) Site Activity (`/admin/visits`) rebuilt around its actual use: a "last seen per person" list (every account, most-overdue first), a clear "30+ days" flag, and an "Alerts" column reusing the same `reachablePushUserIds()`-based logic as the admin home's Alerts card (extracted into a shared `src/lib/admin-alerts-status.ts` so the two can't drift apart) — the old per-visit/per-device detail view was cut down to a collapsed "Raw visit log" section (closed by default) for occasional debugging, no longer the whole page.

- [x] **G5. "I've paid" button: promote it, then decide** · S · Nice · DB: no · Visual: small · [FEAT-6]
  **Shipped (v2.12.44):** Toby's call on I9 was remove, not promote (friends mostly pay by bank transfer or cash directly). Removed the whole self-serve claim feature: `PaymentClaimControl.tsx` (the player "I've paid" button and the admin confirm/reject UI), `PendingPaymentClaims.tsx` (admin hub list) and the `src/lib/payment-claims.ts` data layer are deleted, along with the `/api/payments/claims` create/confirm/reject API and the admin "Remind unpaid" flow (`RemindUnpaidButton.tsx`, `/api/push/payment-reminder`, `src/lib/payment-reminder.ts`) — that flow's push body literally said "tap to mark it paid in the app", so it couldn't survive the button going. The one genuinely generic helper in the old file, `accountPlayerKeys` (resolves an account to its roster name + aliases, used well beyond claims), moved to a new `src/lib/account-roster-keys.ts` rather than being deleted. The weekly settlement-reminder cron (`/api/cron/settlement-reminders`) stays — only its now-pointless "skip players with a pending claim" step was removed, since nothing creates claims any more; its actual push copy ("You owe £X — tap to pay") never mentioned the button, so needed no rewording. The results-poster WhatsApp caption did ("losers, mark it paid in the app") — reworded to "losers, settle up". The core balance/ledger logic (`computeLedger`, the Account page's running balance, the history page's settle buttons) is completely untouched; players still see what they owe and can use the Pay links, and the admin still ticks payments off by hand with the existing Mark Paid button. The `payment_claims` table itself is **not** dropped — `create_payment_claims.sql` got a `-- STATUS UPDATE` note marking it orphaned and safe to drop in a future migration, left for Toby to approve.

## H. Housekeeping (config, docs, repo)

- [x] **H1. Make the database change files match reality** · S · Should · DB: no · Visual: no · [CFG-7, SEC-1]
  Ten of the 27 change files aren't recorded as applied. One of them (`harden_rls.sql`) was never applied, which is why A1 exists. Fix: a one-line "applied / not applied" note at the top of each file, and retire `harden_rls.sql` once A1 is done.
  **Checked 13 Dec 2026:** already done, not by this branch. Every migration file in `supabase/migrations/` now carries a `-- STATUS: ...` line (33 already had one; `save_game_rpc.sql`'s existing "APPLIED 11 Dec 2026" note was just missing the `STATUS:` prefix, now added). `harden_rls.sql` is already marked `STATUS: RETIRED — NEVER APPLIED. DO NOT RUN.`, with a note pointing to the later migrations that cover the same ground, since A1 is shipped.

- [x] **H2. Record the decision on the public player list** · S · Should · DB: no · Visual: no · [CFG-2, CFG-4, SEC "checked and fine"]
  Signed-out visitors can read the list of account names, internal ids, who is admin and join dates, plus *your own* payment handles. **This is not a real problem, and removing it would break things.** The saved data behind Home and Leaderboards, and the sign-up "name taken" check, both read this list while signed out (code checked: `src/lib/shared-data.ts:58-68`, `src/app/signup/page.tsx:104-108`). Your handles are there on purpose so people can pay you (previous review 1.1), and names are already public. *The reports disagree: CFG-2 flags it as medium, while SEC says it is fine and intended. I agree with SEC.* Fix: write it down in the handover notes as an accepted exception to Supabase's warning, and note that the other advisor warnings (the harmless admin check, leaked-password protection on the paid plan only) are known.

- [x] **H3. Fix the docs** · S · Should · DB: no · Visual: no · [CFG-5, CFG-6, CFG-9]
  The README is still the blank starter template. AUTH_SETUP.md still says anyone can read the users table, so following it would reopen the leak fixed last time. Fix: a short README, a corrected AUTH_SETUP, the required Node version, and ignore rules for Firebase key files.
  **Checked 13 Dec 2026:** README and AUTH_SETUP.md are already real/corrected, and the Firebase ignore rule already exists — none of that was by this branch. Only the required Node version was actually missing: added `"engines": {"node": "22.x"}` to `package.json` and a matching `.nvmrc`, matching the version `.github/workflows/checks.yml` already pins CI to.

- [x] **H4. Use Next 16's new name for the middleware file (needs checking)** · S · Nice · DB: no · Visual: no · [CFG-8, BUG-25]
  Shipped (v2.12.41): checked Next's own docs (`node_modules/next/dist/docs/.../proxy.md`) — `middleware` is deprecated as of v16.0.0, renamed to `proxy`. Renamed `src/middleware.ts` → `src/proxy.ts` and its exported `middleware()` function → `proxy()`; `config`/matcher untouched. Verified live: a built production server still sets the `pt_visitor_id` cookie on every request, confirming the renamed file still runs.

- [ ] **H5. Split the live-table code** · L · Should · DB: no · Visual: no · [BUG-22, previous review 3.3, FEAT verdict]
  A single 1,770-line file holds the End Game and money logic, which makes changes risky. *The reports disagree on scope: BUG lists 8 large files, while FEAT says only the live table is worth it. I agree with FEAT.* Do this together with E9 and B1.

- [x] **H6. Automatic checks for the tricky date and link logic** · M · Should · DB: no · Visual: no · [BUG-23, plus tests suggested in MON-1 and MON-3]
  There are no automatic checks for date reading (seasons, sorting), the RSVP links, the once-a-week reminder keys around New Year, the auto-confirm rules, or a game crossing midnight on 31 Dec. Add focused checks, so future changes can't quietly break these.
  **Shipped 14 Dec 2026 (test-only, no player-facing change — no changelog entry):** `seasons.test.ts` and `auto-confirm.test.ts` already covered seasons/sorting and the auto-confirm rule, so left those alone beyond one addition (below). Five files had no tests at all; added focused ones for each:
  - `src/lib/rsvp-action-token.test.ts` (new) — the signed one-tap RSVP-from-notification token. Round trip; a flipped character in either the signature or the body is rejected ("bad signature"); mixing a valid body with a different token's signature ("franken-token") is rejected; malformed strings (no dot, extra dot, empty, oversized, non-string) are rejected without throwing; the claim-shape guards (0 option ids, 11 option ids, a 101-char option id) are rejected while exactly 10/100 chars is accepted; expiry at exactly the boundary, the 8-day MAX_TTL cap for a far-future game date, and — the case this backlog item calls out — a 31 Dec game's token expiring at UTC midnight on 1 Jan, not a day early or late.
  - `src/lib/tv-token.test.ts` (new) — the no-login TV-cast link token. Round trip and determinism; a token for a different game id, a flipped character, a truncated token, and an empty/overlong/non-string token are all rejected.
  - `src/lib/seasons.test.ts` (extended) — one new test for a game that starts 31 Dec 23:30 GMT (London = UTC in December) crossing midnight into 1 Jan: it's scored by its start timestamp, so it lands in 2026 / 2026-Q4, never 2027 / 2027-Q1; a second game starting 1 Jan 00:30 correctly lands in the new year instead; `listSeasons` and `seasonStandings` split the two across the year boundary correctly.
  - `src/lib/game-day-reminders.test.ts` (new) — the "Poker tonight" daily push. The once-a-day dedup key (`push_sends` kind `game-day`, ref = today's London date) claims `2026-12-31` late on New Year's Eve and `2027-01-01` just after midnight — no off-by-one across the rollover. Also: who gets what (in/maybe/unanswered, buttons only for maybe/unanswered, buttons omitted when a date maps to more than one calendar option), a duplicate claim is skipped, and a total send failure releases the claim so a re-run can retry.
  - `src/lib/rsvp-reminders.test.ts` (new) — the Monday "pick your days" push. Only runs on a Monday; skips a weekend already confirmed. The priority case: the group's last weekend of Dec 2027 (Fri 31 Dec – Mon 3 Jan 2028) is a real Fri-Mon game weekend that spans New Year — confirmed the yearly-calendar-poll lookup queries **both** years (`2027-01-01` and `2028-01-01`), not just the Friday's own year, and merges both years' calendar options into one reminder; also covers the once-per-Monday duplicate-claim skip.
  - `src/lib/game-confirm.test.ts` (new) — `namesPreview`'s formatting (0/1/2/3 names, the "+N other(s)" singular/plural cutoff, a custom max); `confirmDate`'s not-found/malformed-date/already-passed guards, idempotent re-confirm (no second send), dry run (reads but writes and sends nothing), and the happy path (excludes the confirming admin from both notified groups even when they're reachable or had RSVPed); `cancelDate`'s "neither place shows it confirmed" guard, undoing both places a date can be confirmed (the `push_sends` row and a directly-confirmed poll) in one call, and the optional cancellation alert's audience.
  No bugs were found in the process — all five files already matched their own doc comments; this is coverage only, with no behaviour changes.

- [x] **H7. Trim the game-night checklist** · S · Nice · DB: no · Visual: small · [FEAT-21, previous review 2.4]
  Shipped (v2.12.42): a new collapsed-by-default "Pre-game check" card on Admin → Test Games (`src/components/admin/PreGameCheck.tsx`), 6 checkboxes covering only what would actually ruin a real game night (creating the game correctly, the clock/sounds working, rebuy+bust Undo, the TV link/cast, the phone bottom bar, and a clean results screen) — condensed from the existing 17-step `docs/game-night-checklist.md`, which is kept in full (unchanged) for post-deploy feature QA, with a pointer added at its top to the new in-app shortcut. Checkmarks are local state only, not persisted — there was no need for more than "did I check these before tonight".

## I. Questions only Toby can answer

- [x] **I1.** Do you still create weekend-by-weekend polls, or only use the yearly calendar? (G1)
  **Answered 11 Dec: only the Yearly Calendar now.** The weekly-poll code can be removed when picked up (see G1).
- [x] **I2.** Who has notifications turned on? The database shows only 1 registered phone. Is it yours? (F1, C4)
  **Answered 11 Dec: yes, that's Toby.** No one else has turned notifications on — worth a nudge to the group.
- [x] **I3.** 4 Dec game: the first (abandoned) table was never saved to the database at all — only the second table (7 players, £335, buy-ins = cash-outs) exists for that night. **Checked 11 Dec: nothing to merge or discard; the £225 was simply never recorded.** (B9, MON-10)
- [ ] **I4.** Signed-out visitors can see the list of account names and your payment handles. Are you happy to keep that? My recommendation is yes (H2).
- [ ] **I5.** Should players be able to change their own player name, or only you? I recommend only you (A2).
- [x] **I6.** When someone signs up with an existing player's name, should you just get an alert, or should they wait for your approval? (A3)
  **Answered 11 Dec: just alert Toby**, no approval gate. (Note: since I5/A2 shipped as "lock only taken names", an existing name can't actually be claimed by someone else anyway — this only matters if that policy changes.)
- [ ] **I7.** For auto-confirm, if Friday and Saturday tie on votes, which night should win? (C1)
- [ ] **I8.** Should the site be hidden from Google and other search engines? (A7)
- [x] **I9.** Do friends mostly pay you in cash or by bank transfer? Is "I've paid" worth keeping? (G5)
  **Answered 11 Dec: remove it.** This is a real build/removal task (payment-claims feature, `payment_claims` table, the Remind Unpaid flow, settlement-reminder copy) — not done yet, needs its own pass.
- [x] **I10.** Correct two existing games' dates (30 Aug → 29 Aug, 5 Dec → 4 Dec). **Applied 11 Dec** (migration `i10_fix_two_game_dates`, backed up first; neither change moves a game into a different season). (B2)
- [x] **I11.** Does anyone else ever host or pay for food? **Answered 11 Dec: no, leave fixed to Toby.** No build needed; revisit if this changes. (FEAT-12)
- [ ] **I12.** Should people who voted "maybe" get the "Poker tonight" alert? (C3)

---

## Left out or demoted on purpose
- **Duplicates merged:** MON-1=BUG-12, MON-3=BUG-3, MON-11=BUG-4, MON-8=BUG-7, MON-12=BUG-6, MON-13=BUG-19, MON-9=UX-3, MON-10=UX-9, SEC-6=CFG-1, CFG-8=BUG-25, SEC-11=PERF-12, FEAT-1=UX-26, BUG-11 with PERF-8, and SEC-2 with SEC-4 and BUG-5.
- **Dropped:**
  - CFG-11 (lockfile duplicates): no user effect.
  - PERF-10 (folded into D5).
  - FEAT-8 (player taglines): speculative.
  - Previous review 4.4 (separate test database): FEAT downgraded it, since test games are already kept out of stats.
  - Previous review 5.3 and 5.4: already shipped.
  - CFG-4: the anonymous admin check is harmless, and leaked-password protection is paid-plan only (known).
- **Demoted to Nice or batched:** BUG-13, BUG-14, BUG-20 and BUG-21 (C7); SEC-7, SEC-10, SEC-12 and SEC-13 (A8).
- **Context from the data:** "I've paid" has never been used (0 claims), so SEC-5's risk is theoretical today. Only 1 phone gets alerts, so the alert bugs (C1, C3) mostly affect the calendar and the calendar feed right now. They will matter more once F1 is done.
