# Product / Features review (FEAT)

Summary: The app is already feature-rich (polls and auto-confirm, live table, TV, settle-up with I've-paid, awards, rivals, posters). The biggest wins now are small: reach (only 1 phone is registered for push), an RSVP-and-pay loop that needs less chasing by Toby, and a "tonight" screen. Removing old per-weekend polls and localStorage leftovers would cut clutter.
Counts: 0 critical, 1 high, 9 medium, 9 low, 2 nice-to-have (21 items). Ratings are value to the group vs effort.
Live-data facts used (read-only aggregate counts): 5 polls ever (2 "Yearly Calendar", 3 per-weekend, last created 15 Jun 2026), 9 games, 33 settlement rows, 0 payment claims, 1 web-push subscription, 0 companion-app push tokens.

## Verdicts on the still-open items from the previous review

- 4.2 Weekly backup: KEEP, and bump to high value. It is the only thing protecting 9 games of history and 33 payment ticks; see FEAT-2.
- 4.3 Error alerts: KEEP, but do it cheaply (Vercel log drain or an email on cron failure); see FEAT-13.
- 4.4 Test database: CHANGE. Test games already isolate fake games from stats. A Supabase branch costs money and effort; instead make local runs impossible to point at production (that is a dev-tooling matter, not a feature). Low priority; downgrade.
- 5.3 Head-to-head on profiles: DROP as written. Already shipped in 2.2.0 (ProfileRivals.tsx shows best opponent and nemesis, linking to /rivals). Only worth adding a "You vs [name]" line on the rivals page share image; see FEAT-17.
- 5.4 RSVP from the notification: DROP as a new item. Already shipped for Android (public/sw.js RSVP_ACTIONS, /api/rsvp/quick); iPhone ignores action buttons (platform limit). The real gap is reach, see FEAT-1.
- 5.5 Host "tonight" mode: CHANGE to a light version, see FEAT-3. A full new mode duplicates Create Game and the live table.
- 3.3 Split the big screens: KEEP but only for LiveGameBoard.tsx (1,770 lines), the screen used on game night with real money. Leave the rest alone unless touched.

---

### FEAT-1 Only one phone can receive notifications
- Severity: high
- Size: S
- Confidence: confirmed (aggregate count: web_push_subscriptions = 1, push_tokens = 0)
- Where: Account page > NotificationSettings; src/components/SignInNudge.tsx; /install
- Problem: Auto-confirm, game-on, vote reminders, payment reminders and the RSVP buttons all depend on push. With one subscription in the database, almost nobody gets any of it, so Toby still chases people on WhatsApp. (The count is of devices, not people; it may also mean subscriptions get cleaned up when a send fails.)
- Fix: Add a one-time card on the Me tab for signed-in users with no push subscription ("Turn on game alerts, 10 seconds"), with iPhone steps via /install (push on iPhone needs the home-screen app). Show Toby a "Who has alerts on: 3 of 12" line on the Admin page so he knows who to nudge. Value high, effort low.

### FEAT-2 No backup of games, payments and polls (open 4.2)
- Severity: medium
- Size: M
- Confidence: confirmed (no backup route or cron in vercel.json, which has only 2 crons)
- Where: vercel.json; no export route exists
- Problem: All history lives in one database. Soft-delete helps with deleted games, but not with an accidental bad merge (Merge Names) or a database problem.
- Fix: Add a third cron that writes a JSON/CSV of games, game_players, game_settlements and polls to Supabase Storage weekly, plus an "Export everything" button on Admin that downloads a CSV for Toby. Also gives a spreadsheet for end-of-year tax-free-hobby bookkeeping. Value high, effort medium.

### FEAT-3 "Tonight" strip on the Admin Game card (replaces 5.5)
- Severity: medium
- Size: M
- Confidence: confirmed (GameCard in AdminHomeCards.tsx only shows "No game running" and a Start button)
- Where: src/components/admin/AdminHomeCards.tsx:280-308, src/app/games/create/page.tsx ("Same as last time", RSVP pre-tick)
- Problem: On game day the Admin card says "No game running right now" even though a confirmed game, a yes list and a venue all exist.
- Fix: When a date is confirmed for today or tomorrow, show: date, venue, who said yes (with count), who hasn't answered, and one button "Start game with these players" which opens Create Game pre-filled (the pre-fill already exists). Skip building a separate mode. Value high, effort low-medium.

### FEAT-4 One-tap RSVP and "I've paid" on iPhone via a link, not a notification button
- Severity: medium
- Size: S
- Confidence: likely
- Where: public/sw.js:189-221, src/app/api/rsvp/quick/route.ts
- Problem: iPhone notification buttons do not work, so iPhone users must open the app, find the weekend and vote.
- Fix: Reuse the signed tokens from rsvp-action-token.ts for a tap-through landing page (/rsvp?t=...) with big In / Out buttons and no sign-in, and put the same link in the WhatsApp reminder text Toby already sends. Value medium-high (most friends are probably on WhatsApp first), effort low.

### FEAT-5 Settle-up: auto-chase on WhatsApp, not only push
- Severity: medium
- Size: S
- Confidence: confirmed (RemindUnpaidButton lists notReachable names but gives no ready message)
- Where: src/app/api/push/payment-reminder/route.ts, src/components/RemindUnpaidButton.tsx
- Problem: People without push are listed and Toby writes the message himself.
- Fix: Next to the not-reachable list, add "Copy WhatsApp reminder" that builds the message (names, amounts, payment link, Revolut/PayPal handle), same pattern as the existing vote WhatsApp reminder (2.9.0). Value medium, effort small.

### FEAT-6 Payment claims are unused; simplify the flow or make it the default
- Severity: low
- Size: S
- Confidence: confirmed (payment_claims = 0 rows; 33 settlements ticked by Toby directly)
- Where: src/app/api/payments/claims/*, src/components/PaymentClaimControl.tsx, PendingPaymentClaims.tsx, ClaimsSection in AdminHomeCards
- Problem: "I've paid" shipped 6 Dec and nobody has used it; the Admin hub still reserves a section for it. Either friends do not know, or they pay in person/cash.
- Fix: Do not remove yet (it is also what stops "you owe" nags). Add one line to the results poster and game-settled push: "Paid? Tap I've paid". Re-check the count in a month; if still 0, remove the claims UI and keep only Toby's tick-off. Value low, effort low.

### FEAT-7 Chip-leader and bust-order banter: "Moment of the night"
- Severity: nice-to-have
- Size: M
- Confidence: speculative
- Where: live event log (EventLog.tsx), ResultsScreen.tsx, game poster
- Problem: The results screen has achievements and leaderboard shake-up but no story of the night.
- Fix: From the events already logged (bust order, rebuys, time of each), generate 3 one-liners on the results screen and poster: "First out: X (21:14)", "Most rebuys: Y (3)", "Biggest comeback". Cheap, funny, shareable. Value medium, effort medium.

### FEAT-8 Season/year "Bounty" side-bets and a nickname for each player
- Severity: nice-to-have
- Size: M
- Confidence: speculative
- Where: users table (player_name), profile page
- Problem: Friend groups love titles but the app only awards stats ones.
- Fix: Let each player get a host-assigned or self-chosen one-line tagline shown under their name on the TV, leaderboards and posters. One text column and one field in Account. Value medium (banter), effort low-medium.

### FEAT-9 Next-game card should show "who's in" with faces
- Severity: low
- Size: S
- Confidence: likely
- Where: src/components/home/HomeHero.tsx, MeDashboard.tsx
- Problem: Home shows "Are you in?" and counts; seeing which friends are in is the main social pull to say yes.
- Fix: Add a row of avatars (PlayerAvatar exists) for yes votes and greyed ones for no-reply, on the home hero and on the poll poster. Data already loaded for the poll. Value medium, effort small.

### FEAT-10 Calendar subscription is hidden
- Severity: low
- Size: S
- Confidence: likely
- Where: src/app/api/calendar.ics/route.ts (changelog 2.2.0 mentions the feed)
- Problem: The feed exists but I found no obvious button in the UI for "Add to my calendar" (verify in Account/poll page).
- Fix: Add an "Add to my calendar" button on the confirmed-game card and on Account, with webcal:// link. Confirmed games then appear on everyone's phone automatically. Value medium, effort small.

### FEAT-11 Stats: "Records" page with named all-time records
- Severity: low
- Size: M
- Confidence: speculative
- Where: src/app/stats/StatsClient.tsx, src/lib/leaderboard-data.ts, awards.ts
- Problem: Leaderboards rank people; there are no group records ("biggest pot ever", "longest game", "most players", "biggest single-night win/loss", with date and who).
- Fix: A small "Hall of records" card on Stats from existing games data (all in shared-data). Value medium, effort medium.

### FEAT-12 Food and venue: split-cost model is hard-coded to Toby
- Severity: low
- Size: M
- Confidence: confirmed (FOOD_PAYER = "Toby", DEFAULT_VENUE = "Toby's House" constants in src/lib/local-store.ts)
- Where: src/lib/local-store.ts, src/lib/ledger.ts, admin/payouts
- Problem: If someone else hosts one night (or pays for the food), settlements are wrong or need manual workarounds. Only matters if hosting ever rotates; ask Toby.
- Fix: If hosting rotates, make "host" and "food payer" per-game fields chosen on Create Game (default Toby). If not, leave as is. Value depends on the answer; ask before building.

### FEAT-13 Error and cron-failure alerts (open 4.3)
- Severity: low
- Size: S
- Confidence: confirmed (no alerting in repo)
- Where: src/app/api/cron/*
- Problem: The two crons (auto-confirm 08:00 UTC, weekly settlement reminder) now run the group's key loop unattended; if one fails, nobody knows until a game does not get confirmed.
- Fix: Have each cron send Toby a push (he is the only admin) on error, and show "Last cron run: ok, 08:00" on the Admin page from the existing push_sends table. Skip a full error-tracking service. Value medium, effort small.

### FEAT-14 Admin: one "Settle & close" checklist after a game
- Severity: medium
- Size: M
- Confidence: likely
- Where: GameHistoryDetails.tsx, SettlementSettleButton.tsx, ShareGamePosterButton.tsx, RemindUnpaidButton.tsx
- Problem: After a game Toby does 4 separate things in different places: check results, share the poster, tick payments, remind unpaid, later pay winners (Admin > Payouts).
- Fix: On the game's page for the host, add a top "After the game" card with those steps as ticks (Results checked, Poster shared, All paid, Winners paid) driven by existing data. Value medium, effort medium.

### FEAT-15 Remove: weekend-by-weekend polls (poll/new, poll/[id], "Force re-poll") if the calendar replaced them
- Severity: low
- Size: M
- Confidence: likely (data: 3 old-style polls, newest 15 Jun 2026; 2.10.2 auto-confirm works on the yearly calendar poll)
- Where: src/app/games/poll/new/page.tsx (422 lines), src/app/games/poll/[id]/page.tsx (656 lines), /api/bank-holidays/sunday-playable (only used by poll/new), admin hub "New Poll", PollCard in AdminHomeCards.tsx
- Problem: Two scheduling systems exist; the yearly calendar is where everyone votes, and the verdict pass of the poll-housekeeping cron still handles old-style polls that no longer get created. The Admin "Poll" card still links to "New poll" and says "No open poll", which will confuse Toby since the calendar is the real poll.
- Fix: Confirm with Toby that he no longer creates weekend polls. If so: delete the two pages, the bank-holiday route, the verdict branch in the cron, and change the Admin Poll card to show the next calendar date and yes count. Keep the old rows in the database. Saves ~1,100 lines and one confusing card. (Check the changelog for the poll/[id] page being linked from past push notifications first.)

### FEAT-16 Remove: localStorage "players" and avatar positions
- Severity: low
- Size: M
- Confidence: confirmed (code comment: "graceful fallback when Supabase isn't configured")
- Where: src/lib/local-store.ts, src/app/players/page.tsx:95,192 (isLocal players), src/app/players/new/page.tsx:85, Dashboard.tsx:102, ProfileClient.tsx:105
- Problem: Early prototype code. A player added on one phone via "Add Player" can show up only on that phone (and can be removed only there), which looks like a ghost player. Also the venue and food-payer constants live in a file named local-store.
- Fix: Make Add Player create only the Supabase record (or the auth user), remove isLocal rows and getStoredPlayers calls, and move FOOD_PAYER, ADMIN_PLAYER, DEFAULT_VENUE to a config file. Value low-medium (removes confusing edge cases), effort medium.

### FEAT-17 Rivals: add share picture and a nav decision
- Severity: low
- Size: S
- Confidence: confirmed (/rivals is in the top NavBar and linked from Leaderboards and profiles)
- Where: src/app/rivals/page.tsx, src/components/RivalsView.tsx
- Problem: Rivalry is the best banter feature but has no shareable picture like results and awards do.
- Fix: Add /api/share/rivals?a=&b= using the same poster code, and a "Share rivalry" button. Value medium, effort small. If top bar gets crowded on phones, drop "Rivals" from the top bar and keep it reachable from Leaderboards and profiles.

### FEAT-18 Merge Names + Restore Games + Test Games: simplify the admin hub
- Severity: low
- Size: S
- Confidence: confirmed (admin/page.tsx lists 8 tools; merge 114 lines, restore 117, test-games 45)
- Where: src/app/admin/page.tsx
- Problem: "Add Player", "New Poll", "Test Games" are in "Game night" next to rarely-used tools. Test Games is only a list of past test games (TestGamesManager) and is also reachable via the "Test game" tick on Create Game.
- Fix: Group as: Game night (Start game, Pay winners, Poll/calendar), People (Add player, Merge names), Safety (Restore games, Export, Site activity, Test games). Hide the three rarely used behind a "More tools" fold. No code removal needed; low risk. Value low-medium.

### FEAT-19 Site Activity page is large for its value
- Severity: low
- Size: S
- Confidence: confirmed (src/app/admin/visits/page.tsx is 377 lines; 2.6.1 spent a release on cleaning it)
- Where: src/app/admin/visits/page.tsx
- Problem: Its main real use is "who has not opened the app lately / who is not signed in". It is the biggest admin page by far.
- Fix: Reduce to one table "last seen per person" plus a "not seen in 30 days" list; drop device-level breakdown. Same data, much shorter page. Combine with FEAT-1's "who has alerts on" line. Value low, effort small.

### FEAT-20 Recap/awards are 2026 only; make them recurring and add a monthly one
- Severity: low
- Size: M
- Confidence: confirmed (route is /recap/[year]; Awards built for 2026 in 2.8.0)
- Where: src/app/recap/[year]/page.tsx, src/components/AwardsNight.tsx, src/lib/awards.ts
- Problem: Awards are a great social hook once a year. A short "Month in poker" auto-post would give a reason to open the app in between.
- Fix: Reuse awards.ts for a quarterly "Season wrap" (seasons.ts already crowns champions), and push it when the quarter ends. Value medium, effort medium. Confirm that /recap/2027 works without code changes at New Year (check awards use of the year).

### FEAT-21 Game-night checklist (open 2.4) should be a button, not a doc
- Severity: low
- Size: S
- Confidence: confirmed (docs/game-night-checklist.md has 17 manual steps; most are clicks Toby already does in a Test game)
- Where: docs/game-night-checklist.md, /admin/test-games
- Problem: 17 manual steps for a non-developer; step 11-17 need other players. It has been open since 10 Dec.
- Fix: Trim to the 6 steps that matter on the night (create, 1-min blinds, rebuy/bust with Undo, TV link, results, share poster) and put it as a collapsible "Pre-game check" on the Test Games page. Drop sound-settings, install and trophy steps (low risk). Value medium, effort small.

---

## Suggested order (value / effort)
1. FEAT-1 (reach), FEAT-3 (tonight strip), FEAT-5 (WhatsApp chase), FEAT-9 and FEAT-10 (small social wins).
2. FEAT-2 (backup), FEAT-13 (cron alerts).
3. FEAT-15, 16, 18 (cleanup) once Toby confirms he no longer uses weekend polls.
4. Banter: FEAT-7, 8, 17, 20.

Ask Toby: do you still create per-weekend polls, does hosting ever move to someone else (FEAT-12), and which people actually have notifications on?
