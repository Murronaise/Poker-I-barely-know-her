# Poker Tracker: full site review (10 December 2026)

What was checked: every page and API route, the database access rules (Supabase RLS),
the Supabase security and performance advisors, live page speed, and the phone layout of
the main pages. Automated checks (71 money-maths tests, type check, lint) all pass.

Sizes: **S** = under an hour, **M** = a few hours, **L** = a day or more.

---

## 1. Fix first: security and privacy

- [x] **1.1 Hide players' emails and payment handles (S–M, high).**
  The `users` table can be read by anyone, signed in or not, using the public key that
  ships in the website. That exposes every player's email address and their Revolut, Monzo
  and PayPal handles. Pages only need names publicly.
  Fix: allow each person to read only their own row (admins read all). Give everyone a
  safe list of `user_id` + `player_name` instead, plus the admin's payment handles so
  players can still pay you. Update the ~25 places that read `users`. The profile
  page currently matches owners by email; switch it to user id.
- [x] **1.2 Stop fake visits being written straight to the database (S).**
  `site_visits` accepts inserts from anyone. Only the server's visit tracker should
  write; anyone else could pad Site Activity.
- [x] **1.3 Turn on leaked-password protection (S, you).** Pro-plan only, so instead passwords now need 8+ characters with letters and digits (11 Dec).
  Supabase → Authentication → Sign In / Providers → Email → "Prevent use of leaked passwords".
- [x] **1.4 Remove dead code (S).** `/api/polls/create-monthly` is a leftover that does nothing.

## 2. Bugs and rough edges

- [x] **2.1 Lifetime Profit chart is misleading on phones (S).** Losing players are drawn
  as tall red bars going *up* the same £ axis as winners, and the rotated names under the
  bars are too small to read. Bars should go below a zero line, with readable names (or a
  ranked list on phones).
- [x] **2.2 Season names don't match (S).** The home page says "Autumn 2026" while
  Leaderboards say "Q4 2026" for the same season. Pick one.
- [x] **2.3 Home page shows zeros before data arrives (S).** For about a second the
  stats read "0 sessions, £0.00, 0 players" before the real numbers appear. Show
  placeholders instead (fixed properly by 3.1).
- [ ] **2.4 Finish the game-night checklist (you).** `docs/game-night-checklist.md`, then
  send me anything that fails.

## 3. Speed

- [x] **3.1 Load home, leaderboards, stats and profiles on the server (M–L, biggest win).**
  These pages arrive empty, then the phone downloads ~450 KB of code and makes ~12
  database calls before showing numbers (about 1.2 s on fast Wi-Fi, likely 3–4 s on
  mobile data). Building them on the server, and refreshing when a game is settled, would
  make them appear almost instantly and cut the database calls.
- [x] **3.2 Database tidy-up (S).** Supabase flags 27 access rules that re-check the login
  on every row, one table without a primary key (`game_players`), and missing indexes.
  Harmless at your size, quick to fix, and it keeps things fast as history grows.
- [ ] **3.3 Split the biggest screens (M).** The live table (~1,800 lines), profile (~1,000),
  create game, account and polls pages are large. Splitting them makes future changes
  safer and lets phones download less code.

## 4. Reliability

- [x] **4.1 Run the money checks on every upload (S).** Have GitHub run the 71 tests
  (plus type check and lint) before Vercel deploys, so a broken change never goes live.
- [x] **4.2 Weekly automatic backup (M).** Export all games, players, payments and polls
  to a file each week (e.g. emailed or stored in Supabase storage).
- [x] **4.3 Error alerts (S–M).** Get told when a page crashes for a player (like the
  Admin page crash) instead of finding out by accident.
- [ ] **4.4 Keep test runs off the live database (M).** Local copies of the app write to
  production. A separate test database (Supabase branch) would stop test data leaking in.

## 5. New and improved features

- [x] **5.1 End-of-year awards night (M).** Builds on the existing `/recap/2026` page:
  winner, most improved, most rebuys, luckiest night, Q4 champion, with a shareable picture
  like the game results one. Timely: the season ends this month.
- [x] **5.2 Payment reminders as phone notifications (S–M).** A weekly reminder job already
  exists; make it a push notification to people who still owe, with a one-tap "I've paid".
- [x] **5.3 Head-to-head on profiles (M).** "You vs Kai: 5 games, +£23", using the Rivals data.
- [x] **5.4 RSVP from the notification (M).** "Game confirmed Friday — In / Out" buttons
  directly on the push notification.
- [ ] **5.5 Host "tonight" mode (M).** One screen before a game: who's in, seats, float,
  buy-ins collected, then straight into the live table.
- [x] **5.6 Funnier leaderboards (S–M, Toby's request).** Give every leaderboard a funny
  name *and* a funny description. Several already have fun names ("Probably Cheating",
  "Food Gremlin") but plain descriptions ("Lifetime net profit at a glance.", "The biggest
  all-time winner."), and "Overall Winners" / "In Form" / "The Rock" are plain throughout.
  All live in `src/lib/leaderboard-data.ts` (~line 254). Keep each description clear about
  what's being measured. Do after the faster-pages work, which also touches leaderboards.
- [x] **5.7 Simpler "Get the app" page (S, Toby's request).** `/install`
  (`src/app/install/InstallGuide.tsx`, ~580 lines) shows every platform's steps at once.
  Instead, start with two big choices, **iPhone** and **Android**, then show only that
  phone's steps. Pre-select the one matching the visitor's device (with a way to switch),
  and keep the one-tap install button where the browser supports it.
- [ ] **5.8 Festive look (S, Toby's pick, 22 December).** Snow and a few Christmas touches
  across the app until New Year. Show him a design first. It should switch itself on and off
  by date (test with the date moved on, so it's sure to go), keep still for people who have
  animations turned off, and never get in the way of the live table. The design is made and
  waiting for his yes: `docs/handoff/festive/README.md`.
- [ ] **5.9 Personal invites (M, Toby's pick, 22 December).** He taps a player's name and
  sends them a private link on WhatsApp. They tap it and they're in as themselves, with their
  past results already linked. Show a design first. Only an admin can make a link (checked on
  the server), and each one works once and runs out. WhatsApp opens links by itself to draw
  the preview, so a link must only be used up by a button press on the page. Needs a database
  change, so ask before applying it.
- [ ] **5.10 Say who's in for them (S-M, Toby's pick, 22 December).** On Polls, an admin can
  mark any player in, maybe or out when they've replied on WhatsApp. It counts like any other
  vote and shows that the host added it; if the player then votes, theirs replaces it. Show a
  design first. Votes are stored against an account today, so players without one need a
  database change (ask first).
- [ ] **5.11 Table looks (M, Toby's pick, 22 December).** Choose the felt colour and card
  backs on the live table. The festive look (5.8) could be the first, then Halloween and
  birthdays. Show designs first. Cards and amounts must be just as easy to read on every look.
- [ ] **5.12 A proper welcome (M, Toby's pick, 22 December).** The first time a player opens
  their invite (5.9), they see their own story: nights played, best win, closest rival. Then
  one button to vote for the next night. Design it together with the invites and reuse the
  recap story (`src/components/recap-story/`). It shows once, it needs a good version for
  someone with no games yet (build on the small `src/components/WelcomeCard.tsx`), and it
  isn't a tour of the app (he dropped that idea before).
- [ ] **5.13 Drop-out alert (S-M, Toby's pick, 22 December).** If someone pulls out of a
  locked-in night, he's told straight away, and anyone who said maybe gets asked if they can
  make it. Votes are saved in two places, so cover both: the Polls page writes them itself,
  and the buttons on an alert go through `src/app/api/rsvp/quick`. Send each alert once only
  (`claimPushSend`), and don't fire on a slip that's put right within a minute or so. Never
  send real alerts while testing.
- [ ] **5.14 Smooth moves between pages (S-M, Toby's pick, 22 December).** Pages slide across
  like they do in a phone app, instead of just swapping. Read
  `node_modules/next/dist/docs/app/guides/view-transitions.md` first. The top and bottom bars
  stay still, going back slides the other way and keeps your place on the page, and people
  with animations turned off see no movement. Phones that can't do it change page as they do
  now. Try it on a real phone before it goes live: a jerky slide is worse than none.

---

## Suggested order

1. 1.1 + 1.2 privacy fix (now; ask before running database changes).
2. 2.1–2.3 quick fixes and 4.1 automatic checks (one small release).
3. 5.1 awards night (before New Year).
4. 3.1 server-loaded pages, then 3.2 database tidy-up.
5. 4.2 backups, 4.3 error alerts, 5.2 payment reminders.
6. The rest as wanted.
