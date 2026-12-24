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
- [x] **3.4 Speed, a second pass (M, Toby's list, 23 December).** Built in 2.12.212. What was slow, what was changed and what
  wasn't worth doing: `docs/handoff/speed/README.md`.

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
- [x] **5.8 Festive look (S, Toby's pick, 22 December).** Built in 2.12.197 from the design he
  approved. On from 1 December to 1 January by itself. Dates are in `src/lib/festive.ts`, the
  pieces in `src/components/festive/`, and the artwork comes from `scripts/draw-festive.mjs`.
- [x] **5.9 Personal invites (M, Toby's pick, 22 December).** Built in 2.12.198 from the
  approved design (`docs/handoff/invite/README.md`). Links are made at `/admin/invites` or on a
  player's page, and open at `/in/<code>`. The rules are in `src/lib/invites.ts`. The
  `player_invites` table was added to the live database on 22 December.
- [x] **5.10 Say who's in for them (S-M, Toby's pick, 22 December).** Built in 2.12.199 from the
  approved design (`docs/handoff/answers/README.md`). On Polls, a host can mark anyone in, maybe
  or out, on the app or not. It counts like any other vote and says "told Toby"; if the player
  then votes, theirs replaces it. Its one new column on the votes table went in just
  before the code.
- [x] **5.11 Table looks (M, Toby's pick, 22 December).** Built in 2.12.204 from the approved design
  (`docs/handoff/table-looks/README.md`): six felts, six card backs and three special nights, picked
  from "Table look" in the table's ••• menu. Players' phones and the TV follow.
- [x] **5.12 A proper welcome (M, Toby's pick, 22 December).** Built in 2.12.198 with 5.9. After
  their card's turned over, a new player sees their own story, then votes for the next nights.
  It's `src/components/invite/WelcomeStory.tsx`, played by the same `StoryPlayer` as the recap.
- [x] **5.13 Drop-out alert (S-M, Toby's pick, 22 December).** Built in 2.12.200 from the approved
  design (`docs/handoff/drop-out/README.md`). If someone pulls out of a locked-in night, Toby's told
  within a minute or two, and anyone who said maybe is asked if they can make it. The database
  notices and has its own once-a-minute timer, so its change goes in before the code. Whether
  it's live is in `docs/handoff/CURRENT.md`.
- [x] **5.14 Smooth moves between pages (S-M, Toby's pick, 22 December).** Built in 2.12.202 in
  the "Slide over" style Toby picked, for hosts only. Toby tried it on a real phone, called it smooth,
  and it's been on for everyone since 2.12.203. Pages slide across like they do in a phone app, the
  top and bottom bars stay still, and going back keeps your place. People with animations turned
  off, on older phones or on a computer change page as before. Rules and traps:
  `docs/handoff/page-moves/README.md`.
- [x] **5.15 Hand Helper: cards in order (S, Toby's list, 23 December).** Built in 2.12.205. The best
  hand shows what makes it first and the rest from low to high (`handParts` in `src/lib/poker-hand.ts`,
  also used by Hand of the Night). Cards that only fill it up to five are face down until tapped.
  Cards slide into any order (`_live/SlideRow.tsx`). The chance never says 0% or 100% unless that's
  certain (`chanceText` in `src/lib/poker-odds.ts`): 0% only ever meant that none of the 4,000 pretend
  deals was won.
- [x] **5.16 Better corner icons (S-M, Toby's list, 23 December).** The big faint icons in the corners
  of tiles are "very basic". Toby then asked for the titles and descriptions to be improved first, and
  for better subjects rather than tidier versions of the old ones. New words and thirty pictures were
  sent on 23 December. Toby asked for a proper picture generator, then left the choice of look to Claude.
  Live in 2.12.206. `docs/handoff/corner-icons/README.md`.
- [x] **5.17 Badges and awards (M, Toby's pick, 23 December).** Built in 2.12.208 from the approved designs. New
  words and glossy 3D pictures for the 21 achievement badges and the seven yearly awards, a cabinet to show the
  badges in, a belt or a cup for each quarter or year won, and a proper awards picture for WhatsApp. Details:
  `docs/handoff/badges-awards/README.md`.
- [x] **5.18 Leaderboards that slide, and ease of use (M, Toby's list, 23 December).** Built in 2.12.211. The chosen
  leaderboard stays in the middle of the strip and the boards can be swiped. The rest came from walking through the whole
  app as a player and as the host: Yes stays yes, one double tap is one rebuy, Fix a mistake, and more in What's new.
- [x] **5.19 Share to TV (M, Toby's list, 23 December).** Built for 2.12.214. A TV opens `/tv` in its own browser and deals five
  cards, a host taps the same five, and it follows every game from then on. Not tried on a real TV yet. Details:
  `docs/handoff/share-to-tv/README.md`.
- [ ] **5.20 One clean, eye-catching look for the whole app (L, Toby's list, 23 December).** Toby put no limits on it. A demo was
  sent on 23 December and nothing gets built until Toby picks a direction. What's behind it is in `docs/handoff/CURRENT.md`.
- [x] **5.21 More pictures made with ComfyUI (M, Toby's list, 23 December).** Good for scenes and objects: the empty, offline and
  page-not-found screens (tiny icons today), and backdrops that change with the season. Not for buttons, the menu or small icons:
  code draws those sharper and faster. Best after 5.20, so pictures aren't made twice. Show Toby drafts first.
  How to make them: `docs/handoff/corner-icons/README.md`.
  **Live since 23 December as 2.12.215.** How it works, and the speed figures: `docs/handoff/scenes/README.md`.
- [ ] **5.22 Better chips in the graphs (S, Toby's list, 24 December).** Drafts sent, nothing built. Real-looking chips cut from one
  ComfyUI stack, still dropped one by one. Everything's in `../ui-pictures/chips`, with a working draft of `ChipStackShape`.
  When building: line the top of each stack up with its value, and decide whether the blind clock and night cards match.

---

## Suggested order

1. 1.1 + 1.2 privacy fix (now; ask before running database changes).
2. 2.1–2.3 quick fixes and 4.1 automatic checks (one small release).
3. 5.1 awards night (before New Year).
4. 3.1 server-loaded pages, then 3.2 database tidy-up.
5. 4.2 backups, 4.3 error alerts, 5.2 payment reminders.
6. The rest as wanted.
