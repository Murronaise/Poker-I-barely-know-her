# Poker Tracker: next-month roadmap (15 December 2026)

**Status, 15 Dec:** Toby approved Q1-Q5, M1/M3/M4/M5, and R2/R3/R6 — all
ready to build. Tournament mode (L1, and L2 which only paired with it) is
rejected. R4/R5 are dropped. R1 turned into a bigger idea — live camera clip
capture from a Tapo CCTV above the table — researched, then confirmed
feasible with Toby (camera, home bridge, and trigger logic all settled); see
its own section below. M2 (the IOU ledger) is **dropped** — keeps the app
scoped to poker rather than becoming a general ledger with friends. Round 3
adds a feedback mechanism (FB1), haptic feedback (UX2-1) and a "how it
works" page (UX2-3) — all approved; PWA shortcuts (UX2-2) dropped. Round 4
(checked live against the running app) adds a chip-stack chart rework
(UI-1, needs a design pass), a Stats-page visual fix (UI-2), a pill-row
scroll fade (UI-3), a sparkline fix (UI-4), and a "Coming up" section on
the changelog (CH1, depends on FB1) — all approved.

## Where this comes from

The original review (`docs/site-review-2026-12-11.md`) is now fully worked
through: every Must/Should item is shipped and live, and Toby closed out the
remaining Nice-tier items on 15 Dec except two:

- [x] **B11** — Pay-winners should net off what they owe you (carried over) — shipped
- [x] **B12** — Make the stats agree: name merges + break-even nights (carried over) — shipped

Everything else below is **new** — proposed by me, not drawn from an existing
backlog, because the earlier specialist reports (`docs/review-2026-12-11/`)
are now almost entirely shipped. Treat this list as a first draft: it leans
on what I know of the app's actual shape (9-12 regular players, roughly
monthly games, casual home-game group), not a generic SaaS feature list.

## How to read this

- **Size:** S = a few hours, M = a day or so, L = several days, needs design first.
- **Suggested model/effort:** per the house rule of mixing models to save
  credits — Haiku for small mechanical work, Sonnet at the effort that
  matches the risk, Opus reserved for genuinely hard design calls.
- **Track:** which of your two accounts/sessions it fits in, chosen so the
  two tracks touch different files and can run in parallel without merge
  conflicts. A **Solo** item isn't part of either track — it's large/risky
  enough to run alone, same treatment H5 got.
- **My take:** a one-line honest opinion, not just a description — some of
  these I'd actually skip given the group's size.

---

## Quick wins (S) — cheap, low-risk, good first batch · **Approved**

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| Q1 | **Player nickname/tagline.** One free-text field per player (host- or self-set), shown under their name on the TV, leaderboards and share posters. Was dropped from the original review as "speculative" — now that everything else is polished, this is a cheap bit of banter. | Haiku / low | A |
| Q2 | **"Personal best" push nudge.** When a player's result that night beats their own all-time biggest single-night win, send them a one-off congratulatory push. Reuses `StatsClient.tsx`'s existing per-player win computation. | Sonnet / low | A |
| Q3 | **Self-service "export my data."** A player downloads their own game history + payment history as CSV, separate from Admin's full export (A4). Small, mostly reusing existing queries scoped to one player. | Haiku / low | B |
| Q4 | **Snooze on the "You owe £X" chip.** Right now it's just visible or dismissed; add a "remind me tomorrow" option instead of only on/off. | Sonnet / low | A |
| Q5 | **Admin control for auto-confirm's quorum and window.** `DEFAULT_MIN_PLAYERS` and `AUTO_CONFIRM_WINDOW_DAYS` are hardcoded constants today (`src/lib/auto-confirm.ts`). A tiny Admin settings row would let you tune these without a code change — useful since the group's size might drift. | Sonnet / low | B |

**My take:** all five are genuinely cheap and low-risk. Q1 and Q2 are pure fun/engagement; Q3-Q5 are small quality-of-life. I'd do all five in one sitting if you want a quick confidence-building batch.

---

## Medium (M) — a day-ish each, real design decisions · **M1/M3/M4/M5 approved, M2 dropped**

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| M1 | **Guest / one-off player support.** Let an unregistered friend-of-a-friend play one night — tracked in that game's buy-in/cash-out and rebuy log like anyone else, but with no account, no push, no lifetime stats. Needs a small schema addition (a guest marker on `game_players`) and UI for "add a guest" on the live table. | Sonnet / medium | A |
| M3 | **Lightweight reactions on a finished game.** A row of emoji reactions (👍🔥😂) under the results screen — pure social glue, new table + RLS, no moderation needed for a 9-person friend group. | Sonnet / medium | A |
| M4 | **Admin attendance analytics.** "Who hasn't played in N weeks," turnout by day-of-week, a simple trend line — entirely derivable from existing `games`/`game_players` data, no new tables. | Sonnet / medium | B |
| M5 | **Multi-host support.** `is_admin` is already a plain per-row boolean (checked: no code assumes exactly one admin) — this is really just a safe Admin UI to grant/revoke a second trusted player's admin flag, instead of needing SQL. Worth doing if you ever want someone to co-host when you can't make it. | Sonnet / medium | B |
| ~~M2~~ | ~~Casual IOU ledger.~~ **Dropped 15 Dec 2026** — keeps the app scoped to poker rather than a general ledger with friends. | — | — |

**My take:** M1 and M3 are the most "fun" ones — guest support in particular closes a real gap (a friend-of-a-friend playing tonight currently has no clean path). M4 and M5 are useful admin plumbing, lower excitement but genuinely useful.

---

## Large (L) — real token cost, needs a mockup first, one at a time · **Rejected**

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| ~~L1~~ | ~~**Tournament / knockout mode.**~~ **Rejected 15 Dec 2026 — "that's not how we play."** | — | — |
| ~~L2~~ | ~~**Finish H5's remainder.**~~ Only existed to bundle with L1 — no longer scheduled now L1 is dropped. Not rejected outright, just has no active reason to happen soon; revisit if `LiveGameBoard.tsx` is ever touched for something else. | — | — |

---

## Round 2 (15 Dec) — more ideas, at Toby's request · **R2/R3/R6 approved, R4/R5 dropped**

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| R2 | **Chip-stack timeline chart.** A rough per-player stack-over-time line on the game history page, built from `game_events`' timestamped rebuys/busts (live since 14 Dec) — no new data needed, purely a new chart over what B10 already logs. | Sonnet / medium | B |
| R3 | **Win/attendance streaks.** "3-game win streak," "hasn't missed a night in 10 weeks" — shown on the profile page, derived from existing game history, no new tables. | Haiku / low | A |
| R6 | **Informal side-bets for the night.** A lightweight "first to bust buys pizza"-style prop players can set before a session, resolved by the host afterwards. | Sonnet / medium | B |
| ~~R4~~ | ~~Monthly settle-up digest.~~ **Dropped 15 Dec 2026.** | — | — |
| ~~R5~~ | ~~Optional buy-in cap.~~ **Dropped 15 Dec 2026.** | — | — |

---

## R1, reconsidered — live camera clip capture (Tapo CCTV) · **Confirmed feasible, scoped**

Toby's actual ask: a Tapo camera will hang above the table, and the one piece
of media worth having is **saving a clip of a big win**, not manual photo
uploads. Researched before committing to a design (see sources below), then
confirmed the open questions directly with Toby on 15 Dec:

| Question | Answer |
|---|---|
| Camera model | Mains-powered, pan-tilt (C200/C210/C225 class) — local RTSP/ONVIF should be available. That camera has since broken (December 2026), so this waits for its replacement. |
| Home bridge | **Already exists** — Toby already runs Home Assistant with Tapo Control. The new camera will need adding to it. Removes the single biggest unknown. |
| Remote access to that Home Assistant instance | No (none known) — so the app can't push a webhook to it. Design uses polling instead. |
| What counts as a "big win" | Both: clip **every bust automatically** (so nothing is missed), and separately **flag/highlight** personal-best or standout moments so they're easy to find later. |

- **No official Tapo API for pulling clips** — confirmed via
  [pytapo](https://github.com/JurajNyiri/pytapo) (an unofficial local-network
  library) and the
  [HomeAssistant-Tapo-Control](https://github.com/JurajNyiri/HomeAssistant-Tapo-Control)
  custom component's own docs
  ([community thread](https://community.home-assistant.io/t/custom-component-tapo-cameras-control/231795)).
  Since Toby already runs Tapo Control in Home Assistant, its "Media Sync"
  feature is the path: it already downloads recordings locally and fires a
  `tapo_control_media_downloaded` event HA automations can react to.
- **RTSP/local access needs a mains-powered camera** — confirmed Toby's is
  ([TP-Link's own ONVIF/RTSP guidance](https://community.tp-link.com/us/home/kb/detail/412794)
  says battery Tapo models disable it to save power; his isn't battery).

**Confirmed design (no remote HA access, so polling, not a webhook):**
1. A bust (or any event worth a clip) fires during a live game → the app
   writes a row to a new `game_clips` requests table: game id, player,
   timestamp, and a flag for whether it's a highlight (personal best /
   biggest pot — computed the same way Q2's "personal best" push already
   does).
2. Home Assistant polls a small new endpoint (e.g. `/api/clips/pending`,
   protected the same way the cron routes are — a bearer secret, not a user
   session) every 15-30 seconds for new unclaimed requests.
3. An HA automation finds the matching Media-Sync'd recording for that
   timestamp, trims it (e.g. 20s before/after), and POSTs the finished clip
   back to a new `/api/clips/upload` route (same bearer-secret pattern),
   which stores it in Supabase Storage and writes the `game_clips` row.
4. The app shows a "Watch the clip" button next to that moment on the
   results screen and event log — highlighted ones get a distinct badge.

**My honest take:** still a genuine "Large" item — two new API routes, a new
table + RLS, an HA automation Toby will need to build/import on his end, and
UI for playback — but it's no longer blocked on anything unknown. The 15-30s
polling delay just means the clip shows up in the app a little after the
moment, which is fine for "watch it back later," not a live-replay feature.
Worth a design-first pass (what the HA automation needs to look like, so
Toby can build or import it) before writing any poker-tracker code, and I'd
run it solo rather than splitting it across Track A/B, since testing it
needs Toby's actual camera and can't be verified independently the way most
features here can.

---

## Round 3 (15 Dec) — feedback and a how-to page · **Approved**

### Feedback — a way for players to tell Toby something

Toby's own ask, not a brainstormed idea. Nothing like this exists today
(checked — no `feedback` table, no form anywhere).

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| FB1 | **In-app "Send feedback."** A small entry point (Account page, or a persistent icon) opens a short sheet: free-text message, optional category (bug / idea / other), submitted against a new `feedback` table (RLS: insert your own row only). An Admin inbox page lists every submission newest-first with a "mark seen/done" toggle, and Toby gets a push when a new one lands (reusing the existing push pipeline). | Sonnet / medium | A |

**Still open:** named or anonymous feedback. Recommendation: named — this
group doesn't need the social distance an anonymous box is usually for, and
losing the ability to follow up ("what did you mean by X?") seems like the
bigger cost. Decide this before the build starts.

### UI/UX, round 2

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| UX2-1 | **Haptic feedback on live-table money taps.** Rebuy, bust, confirm-payment already have visual feedback; a short `navigator.vibrate()` buzz (same pattern `PullToRefresh.tsx` already uses) on each gives a tactile confirmation for a host tapping one-handed at the table. | Haiku / low | A |
| UX2-3 | **A "how it works" page.** Toby's actual ask, not the one-time tour I first proposed (dropped): a dedicated, revisitable page (reachable from the nav or Account) that walks through the app's own features — calendar voting, auto-confirm, the live table, settle-up, stats — rather than a modal shown once at signup. Doubles as a place for brand-new friends to self-serve, and for existing players to be reminded a feature exists. | Sonnet / medium | B |

~~UX2-2~~ (PWA home-screen shortcuts) — **dropped, Toby's call.**

### UX2-4 — Make the "how it works" page show, not just tell (Toby's own request, 16 Dec)

Right now UX2-3's page explains each feature in prose. Toby's ask: replace
the big text blocks with animations, short videos or screenshots per
section so a new player can actually see the feature rather than read about
it.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| UX2-4 | **Add a visual demo to each "How it works" section** — calendar voting, auto-confirm, the live table, settle-up, stats, etc. **Scoping call:** real screen-recorded video of signed-in flows isn't practical to build or keep in sync safely (needs Toby's own login, and would need re-recording every time a screen changes); a real static screenshot is possible for signed-out pages but not most of these, which are behind login. Recommend small, purpose-built looping animations per section instead — same custom Framer Motion/SVG style already used for the raining-chips effect, achievement celebration and cards-dealt animation, not a generic fade-in — so each section gets its own short, illustrative loop (e.g. a mini calendar filling in a vote, a mini live-table rebuy ticking up) rather than a photo or recording of the real app. Toby can still drop in real screenshots afterward for any section where one's easy to get (anything signed-out, like the calendar or a sample history page). | Sonnet / medium-large | B |

**My take:** worth doing properly rather than quickly — a handful of small custom animations, each tailored to what it's explaining, will read as a lot more premium than a slideshow of plain screenshots, and matches the house rule against generic/plain styling.

---

## Round 4 (15 Dec) — UI craft pass · **Approved**

Checked these live against the running app (localhost, read-only, your real
data) rather than guessing. Screenshots and exact locations below.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| UI-1 | **Rework the chip-stack chart, especially negative stacks.** Confirmed live: positive (green) bars render as a proper 3D ridged chip stack, but negative (red) bars — once a player is down overall — render as flat vertical candy-stripes with no visible rounded chip face at all. Toby flagged this before (on the other account) as "looks weird, especially negative" — confirmed it's real and reproducible, not a one-off. Lives in `src/components/LifetimeProfitChart.tsx`'s `ChipStackShape`, used on Home, Leaderboards and Stats. This is a visual-craft problem, not a numbers bug — needs a design pass (sketch how a "losing" stack should actually look) before any code changes, not a quick tweak. | Opus / high, design mockup first | Solo |
| UI-2 | **Bring the Stats page's plain bar chart in line visually.** "Pot size per session" is a flat teal bar chart next to Home's and Leaderboards' bespoke chip-styled ones. Unlike UI-1, pot size is never negative, so this can reuse the chip visual immediately — no need to wait on the negative-stack rework. | Sonnet / medium | B |
| UI-3 | **Edge-fade on horizontally-scrolling pill rows.** Leaderboards' time-period filter and category tabs get hard-cut at the screen edge with no hint there's more. The exact fix already exists in the codebase — `LifetimeProfitChart.tsx` has a `scrolledToEnd` state, a gradient fade, and a "Swipe/Scroll →" pill for its own horizontal scroll case. Reuse that pattern rather than inventing a new one. | Haiku / low | A |
| UI-4 | **Fix the player-card sparkline for 1-2 session players.** Confirmed live on a real 1-session player's card: with only one data point, the "trend" renders as an odd angular solid wedge instead of a sensible mark. Special-case low-session players (a dot, or no sparkline below 2-3 games). | Haiku / low | A |
| UI-5 | **Colour-accent the Home page's four stat tiles.** The Calendar, Awards Night and Season Race cards each get their own coloured border/glow (teal, gold, green) tied to their icon. The Sessions/Pot/Players/Biggest Pot tiles below them are plain grey boxes despite already having coloured icons — a matching subtle tint per tile would make the dashboard read as one consistent system. | Haiku / low | A |

## Round 5 (15 Dec) — full-site pass, signed in as Toby · **Approved**

Checked every signed-out page, then had Toby sign in (in the browser pane
himself — his credentials, never entered by me) to check Account, Home
signed-in, and the Admin hub.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| UI-6 | **Home's calendar banner truncates awkwardly once signed in.** Signed out it reads "Vote on the next date" in full. Signed in, "LOG IN" becomes "VOTE NOW" (wider), squeezing the heading down to "Vote on the next d...". Confirmed live on Toby's own account. Let the heading wrap to a second line, or shorten it responsively, instead of truncating mid-word. | Haiku / low | A |
| UI-7 | **Explain the bank-holiday star on the poll calendar.** Some dates show a small gold star (confirmed in `PollsCalendarClient.tsx`: `option.is_bank_holiday`) meaning "bank holiday weekend" — explained in the per-date detail sheet, but not in the calendar's own legend, and marked `aria-hidden` so even a screen reader gets nothing. Add it to the legend row and give the grid icon a label. | Haiku / low | B |
| UI-8 | **Rebuy preset buttons cut off their own text on the live table.** Opened a real test game to check: on a real phone width, the row reads "REBUY · +£10.00 · +£25.00 · +£50.0" — the third button's label is genuinely clipped mid-digit (the underlying label is "£50.00" in full; this is a rendering overflow, not a content issue). The highest-value fix of this whole pass — it's the screen in front of a host's thumb handling real money every game night. | Haiku / low | A |
| UI-9 | **Profile pictures aren't centred in their circular frame.** Toby's own catch. Confirmed on Jake's profile — `PlayerAvatar.tsx` uses plain `object-cover` (defaults to centring the geometric middle of the photo), but a photo's face often isn't in the geometric middle of the uploaded image, so the crop can land oddly (seen: face pushed to one side, empty space filling the rest of the circle). Framed as an addition rather than a one-line CSS tweak: add a simple crop/reposition step to the picture uploader (drag to position within the circle before saving) so players control their own crop, rather than trusting `object-cover` to guess correctly. | Sonnet / medium | B |

Admin hub, Login, Install and Account pages all checked out clean. Live
table checked via a real test game (never touches stats) — only UI-8 found.

### Additions (15 Dec) — not fixes, new things to add · **Approved (minus one)**

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| UI-10 | **A themed celebration when an achievement unlocks.** Confetti exists today only in the static share-poster images (`api/share/game-poster`), never as a live moment in the app — unlocking one of the 21 achievements currently just appears, next time the page loads. Add a burst animation the moment it unlocks, themed to the app rather than generic confetti: poker chips flying out alongside the confetti, not just paper scraps. | Sonnet / medium | A |
| UI-11 | **Table-felt texture on the live table screen.** The one purely decorative idea here — a subtle green felt texture or vignette behind the player cards, only during a live game, since it's the one screen that's an actual poker table. Every other screen shares the same dark theme; this would be the only screen with its own mood. Nice-to-have. | Haiku / low | A |
| UI-12 | **Medal icons on Home's Season Race widget.** The full Leaderboards page already shows gold/silver/bronze medal icons for the top 3; the smaller Season Race list on Home just uses plain grey "#1/#2/#3" numbers. Bring the same medals to that widget — reuses what's already built. | Haiku / low | B |
| UI-13 | **A chip-stack blind-level timer.** Instead of the level countdown just being a plain number, visualize time-to-next-level as a stack of chips depleting — the same chip-visual language already used on Home, Leaderboards and Stats, applied to the timer instead of a chart. | Sonnet / medium | B |
| UI-14 | **A one-time "cards dealt" animation when a live game starts.** When the host taps Start, cards visually deal out to each player's avatar before settling into the live table — a small flourish exactly once per session, not an ongoing animation. **Toby's own extension:** eventually sync this to the CCTV camera actually seeing the real deal happen, rather than it being a purely cosmetic animation. Not buildable yet (the camera feature itself isn't built, and this would need the camera to detect a deal event specifically, not just save clips) — flagged as a future direction for the CCTV feature once that's live, not scoped now. | Sonnet / medium (animation only, for now) | A |

~~A personal "Share my profile" card~~ — **dropped, Toby's call.**

### Noted for later — not scoped, not approved to build

Two things Toby mentioned that don't change anything on this roadmap today,
but matter for how future card-level features get designed:

- **The group plays Omaha, not Hold'em.** Hold'em is rare — a few rounds
  within an otherwise-Omaha night, never a whole session. Nothing in the
  app currently tracks individual hands or hole cards, so this hasn't
  mattered yet — but it will the moment anything does (see below). Saved
  to memory so it isn't lost before that day comes.
- **Toby plans to eventually get a card-shuffling/dealing machine, with a
  camera underneath to track which cards each player is actually dealt.**
  The goal: real card-level stats and achievements (hand histories, bad
  beats, biggest pot by hand strength, bluff stats) — a much deeper
  category of feature than anything on this roadmap, which only covers
  buy-in/cash-out-level stats. No hardware exists yet and no timeline was
  given. When this does get scoped, it needs to be designed for Omaha's
  4-hole-card hands from the start (2 used + 3 board, not Hold'em's best-5-
  of-7), not retrofitted from a Hold'em-shaped assumption. This is the
  same underlying capability UI-14's "sync to camera" idea and the CCTV
  clip-capture feature both point at: a camera that can see the table and
  feed real events back into the app, not just capture video.
- **Live hand-strength assistance for new players.** Once the camera can
  see both the community cards and each player's hole cards, Toby wants
  each player's own app to show their current hand strength in real time
  ("pair of jacks," "flush draw") — aimed at helping new or inexperienced
  players read the table, not a feature for regulars. Needs a hand-
  evaluation engine on top of card recognition (Omaha's rules, not
  Hold'em's), and has to be strictly per-player and private — each
  person only ever sees their own hand in their own app, the same way
  push notifications already work per-user, never a shared table display.

### Changelog: a "Coming up" section — Toby's own request

Ties directly to FB1: once feedback has somewhere to land, players should be
able to see it's actually being looked at, not just sent into a void.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| CH1 | **"Coming up" section on the What's New / Changelog page.** Extends FB1's inbox with a status beyond seen/done (e.g. received → planned → in progress → done) and an optional short admin-written public blurb per item. The Changelog page (which already lists versions newest-first) gets a new section above the version list showing anything currently "planned" or "in progress," in Toby's own words, not the raw feedback text. Depends on FB1 shipping first. The nav's "More" menu (Leaderboards / Stats / Rivals / What's New / Install the app) is the natural place for both FB1's entry point and UX2-3's how-to page, alongside the existing What's New link. | Sonnet / medium | B |

### Changelog: fix the bloat — Toby's own complaint, 15 Dec

Toby's words: "it feels bloated and hard to see what was added when." Checked
the actual page: `src/app/changelog/page.tsx` already collapses each version
by default and shows its date in the header — but it's a flat list of every
version ever shipped. `src/lib/changelog.ts` is 1,194 lines, well over 100
releases, several of them same-day patches sitting as separate near-identical
rows. That's the bloat: no grouping by month, no merging of same-day
releases. Should ship **before** CH1, not after — CH1 adds a whole new
section on top of this same page, which only makes the problem worse if the
underlying list isn't cleaned up first.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| CH2 | **Group the changelog by month; merge same-day releases.** Two changes to `src/app/changelog/page.tsx` (plus a new grouping helper in `src/lib/changelog.ts`, alongside the existing `groupItemsByCategory`/`groupItemsByType`): (1) a sticky month header (e.g. "December 2026") over each month's versions, with only the current month expanded by default and older months collapsed as one unit; (2) several releases dated the same day merge into a single entry instead of sitting as separate rows. Both approved — A+B together, Toby's words. | Sonnet / medium | B |

### Round 6 — bugs from Toby's own testing, 15 Dec · **All 18 fixed and shipped**

Toby tested the live app directly and found these. All 18 are now fixed,
merged and deployed to production (15 Dec, same day). BUG3's second blind
level was corrected to 20p/40p (Toby confirmed, overriding the original
20p/30p wording) and BUG2's fix was extended to the Players tile too
(Toby confirmed all four Home stat tiles should match). BUG14's major/minor
rule ("major" = contains a feature/breaking item) is built and live — flag
if you want a stricter bar (e.g. 2+ features).

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| BUG1 | ✅ **Home:** the "Dashboard" heading should read "Home" — as worded today it overlaps the button box next to it. | Haiku / low | A |
| BUG2 | ✅ **Home:** the "Pot" stat pill's colour doesn't match the "Sessions", "Players" and "Biggest Pot" pills next to it — bring it in line. | Haiku / low | B |
| BUG3 | ✅ **New Game:** the default blind schedule should be 10/20 → 20/30 → 30/60 → 40/80 → 50/100 (Toby's own numbers), and the "Blind Schedule: Custom" option on the create-game page should start pre-filled with this same sequence rather than blank. | Sonnet / low | A |
| BUG4 | ✅ **New Game:** the Blind Timer's "increase every" preset buttons (10m/15m/20m/30m) are missing a 60-minute option — add it. | Haiku / low | B |
| BUG5 | ✅ **Live table:** it isn't clear the Timer-and-log panel is actually open — it's shown under the player cards with no clear visual cue that it expanded. | Sonnet / low | A |
| BUG6 | ✅ **Live table:** the buy-in field doesn't come pre-filled even when a default (e.g. £25) was selected at game creation. | Sonnet / low | B |
| BUG7 | ✅ **Live table — real money, highest priority of this batch:** entering any value into Cash Out incorrectly busts the player, regardless of the value entered. | Sonnet / medium | A |
| BUG8 | ✅ **End game:** the "Fix" button is redundant — a value can already be entered directly next to a player without it. Remove it. | Sonnet / low | B |
| BUG9 | ✅ **End game:** "Split evenly" doesn't show a before-and-after preview of how it changes each player's result before applying it. | Sonnet / medium | A |
| BUG10 | ✅ **End game:** the "Back to table" and "Return to dashboard" buttons should be left-aligned, not centred. | Haiku / low | B |
| BUG11 | ✅ **Polls:** tapping Undo on a vote fails ("failed to save vote") and reverts to no vote, instead of restoring the vote it had before. | Sonnet / low | A |
| BUG12 | ✅ **Install the app:** the page tells you to turn on notifications even when they're already on. | Sonnet / low | B |
| BUG13 | ✅ **What's New:** the date header stays stuck in the middle of the screen while scrolling, and every December release appears to render expanded rather than only the current month (CH2's "only latest month open" behaviour isn't holding). | Sonnet / medium | A |
| BUG14 | ✅ **What's New:** entries should show whether a release is a major or minor update. | Sonnet / medium | B |
| BUG15 | ✅ **Stats:** one of the chip stacks in "Pot size per session" is missing its date label underneath. | Haiku / low | A |
| BUG16 | ✅ **Leaderboards:** some players show both a + and a − next to their name at once. | Sonnet / low | B |
| BUG17 | ✅ **Admin → Attendance:** changing a filter (e.g. 12w → 8w) and then tapping "Back to Admin" doesn't leave the page — it undoes the last filter change instead (back to 12w) rather than navigating away. | Sonnet / medium | A |
| BUG18 | ✅ **Throughout the app:** remove the second "Poker Tracker" footer line at the bottom of every page — the same branding already sits in the header, so the bottom one is redundant. | Haiku / low | B |

---

## Build order (15 Dec) — starting now

Reviewed everything approved above and sequenced it by value-vs-risk, not
just by size. One rule before anything starts: **decide named vs anonymous
for FB1** (recommendation: named) — it changes the table schema, so it
has to be settled before that item is picked up, not during it.

### Track A

| Order | Item | Why here |
|---|---|---|
| 1 | **UI-8** — rebuy button cutoff | Ships first, full stop — it's a real-money bug on the live table, used every game night. Cheap and zero-risk. |
| 2 | B11 — pay-winners netting | Carried over, already scoped, no new thinking needed. |
| 3 | B12 — stats agreement (merges + break-even) | Same — already scoped. |
| 4 | UI-6 — calendar banner truncation | Cheap, already confirmed live. |
| 5 | UI-4 — sparkline fix (1-2 session players) | Cheap, already confirmed live. |
| 6 | UI-5 — stat tile colour accent | Cheap, pure CSS. |
| 7 | UI-3 — edge-fade scroll pattern | Cheap, pattern already exists elsewhere to copy. |
| 8 | UI-11 — table-felt texture | Cheap, decorative, no dependencies. |
| 9 | Q1 — nickname/tagline | Quick win, no dependencies. |
| 10 | Q2 — personal-best push nudge | Quick win, reuses existing per-player computation. |
| 11 | Q4 — snooze on "you owe" chip | Quick win. |
| 12 | R3 — win/attendance streaks | Low effort, no new tables. |
| 13 | UX2-1 — haptic feedback on live-table taps | Low effort, pattern already exists to copy. |
| — | *Week 1 ends here* | |
| 14 | M1 — guest/one-off player support | Closes a real gap (a friend-of-a-friend has no path tonight); do this before FB1 so feedback-giving players are never blocked by missing guest accounts. |
| 15 | M3 — lightweight reactions | Independent, no schema overlap with M1. |
| 16 | **FB1 — feedback mechanism** | Decide named/anonymous first (see above). Once live, Track B's CH1 can start. |
| 17 | UI-10 — achievement celebration (confetti + chips) | Medium effort, no dependencies. |
| 18 | UI-14 — cards-dealt animation (**animation only**, no camera sync) | Medium effort, no dependencies yet — the camera-sync half waits on the CCTV feature existing. |

### Track B

| Order | Item | Why here |
|---|---|---|
| 1 | UI-7 — bank-holiday star legend | Cheap, already confirmed live. |
| 2 | Q3 — self-service "export my data" | Quick win, reuses existing queries. |
| 3 | Q5 — admin auto-confirm settings | Quick win. |
| 4 | R2 — chip-stack timeline chart | Low/medium effort, data already logged (`game_events`). |
| 5 | R6 — informal side-bets | Medium effort, independent. |
| — | *Week 1 ends here* | |
| 6 | **CH2 — group changelog by month, merge same-day releases** | Toby's own complaint ("bloated, hard to see what was added when"), and it has to land before CH1 — no point adding a new section to a page that's still hard to scan. |
| 7 | M4 — admin attendance analytics | No new tables, pure derivation. |
| 8 | M5 — multi-host support | Small, safe Admin UI over an existing boolean. |
| 9 | UX2-3 — "how it works" page | Medium effort, independent. |
| 10 | UI-2 — Stats page chart consistency | Doesn't need to wait on UI-1 (pot size is never negative). |
| 11 | UI-9 — profile picture crop/reposition tool | Medium effort, independent. |
| 12 | UI-12 — medal icons on Season Race | Cheap, reuses existing Leaderboards styling. |
| 13 | UI-13 — chip-stack blind timer | Medium effort, independent. |
| 14 | **CH1 — changelog "coming up" section** | **Blocked until Track A's FB1 (#16) merges** — don't start this before then. Last item on Track B for that reason, not because it's hard. |

### Solo (needs Toby, not split across tracks)

- **Week 3-4:** CCTV clip-capture — design-first pass on the HA automation
  shape (so Toby can build/import it), then the two new API routes, the
  `game_clips` table, and playback UI. Can run alongside both tracks since
  it touches entirely different files, but needs Toby's own camera to test
  against, so it's not parallelizable the way Track A/B are.
- **Whenever there's room for a design pass:** UI-1 (chip-stack rework,
  especially negative stacks) — needs a mockup/design decision first, not
  urgent, but the one item with real craft risk if rushed. Good candidate
  for a quiet week once Track A/B's queues are flowing.

### Not on this timeline — hardware doesn't exist yet

The dealing-machine card-tracking vision and live hand-strength assistance
(both under "Noted for later" above) stay off this timeline entirely —
no hardware, nothing scoped. Revisit once the camera or dealing machine
actually exists.

## Round 7 (16 Dec) — more animated moments, Toby's own request · **Built, merged and deployed**

Toby asked where animation could still add something across the app. Surveyed
what already has a bespoke, high-fidelity animated moment (the chip-drop on
chart bars, the achievement-unlock burst, the cards-dealt flourish, the five
How It Works demo loops) versus pages that only use plain fade-ins, and
proposed the gaps below. Toby picked all four.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| AN1 | **A moment when someone's marked "Paid."** Real money, happens every game, currently just a tick with no flourish. | Sonnet / low-medium | A |
| AN2 | **A drumroll-style reveal of the night's final standings** on the results screen, instead of an instant display — the actual climax of the evening, biggest winner revealed last. | Sonnet / medium | A |
| AN3 | **Stat numbers animate up to their value on load** instead of appearing instantly — Home's headline stats, Leaderboards, Stats page. Cheap, broad polish across several pages. | Haiku / low | B |
| AN4 | **Bring the poll lock-in flourish to the real Polls page.** The padlock-closing animation already exists as a mockup on the How It Works page (UX2-4's `LockInDemo.tsx`) — reuse that visual language for when a night actually locks in on `/games/poll`. | Sonnet / low-medium | B |

**My take:** AN1 and AN2 are the ones with real emotional weight (money and the night's outcome); AN3 and AN4 are smaller, broadly-applicable polish. All four are independent — different files, safe to build in parallel.

**Shipped 16 Dec.** AN3 (stat count-up) and AN4 (poll lock-in) verified for real in a
local preview — Home, Leaderboards, Stats and the Polls page all render correctly,
375px included. AN1 (paid flourish) and AN2 (results drumroll) only reach real UI
behind a live-game/admin flow that can't be driven from a local preview without
touching production data, so those two were verified by their build sessions on a
throwaway preview page with fake data, not on the real signed-in screens — worth
a glance on the next real game night to confirm the paid-tick flourish and the
end-of-game reveal look right in practice.

---

## Round 8 (16 Dec) — fresh UI audit, Toby's own request · **Fixed and shipped**

A standalone session audited everything that's shipped recently (guests, reactions,
feedback, the new chip art, the How It Works demos, Round 7's animations) for rough
edges, without fixing anything yet. It found 9 things: 6 genuine bugs/gaps and 2
taste calls about chip-style consistency, plus one note that nothing looked broken
layout-wise anywhere it could check.

Toby approved fixing all 6 bugs plus one of the two taste calls (bringing the paid
flourish, settle-up demo and results-drumroll burst onto the same side-on chip as
the charts; left the "chips look like a checkerboard pattern" one alone for now).
Fixed: the food/profit overlap on a past game's Standings tab, the squashed payment
Breakdown box, guests being skipped as a night's winner/count/search outside their
own game, a count-up flash-to-zero glitch, a podium-wrap bug at 375px, chip-style
consistency across the paid flourish/results burst/settle-up demo, How It Works
copy catching up to guests/reactions/Send Feedback, and What's New's "Latest" badge
crowding the newest day's header on phones. Verified for real wherever reachable
without signing in; two of the guest-visibility fixes were only traced through the
code (no live guest game to test against) — worth a glance once a guest actually
plays and wins.

Separately, a visual-polish round (stat tiles on Home/Stats/Profile, the chip-bar
checkerboard look, Leaderboards' empty space, a matching app icon) was worked
through directly with Toby across several sessions and is live: Profile got a
scoreboard-style redesign (hero lifetime-profit card + a per-night bar chart
replacing the old line chart), the chart chip bars now read as distinct chips
with a clear edge stripe instead of a woven/checker texture, Leaderboards fits
cleanly on phone with no dead space, and the app icon matches the header chip.

---

## Round 9 (19 Dec) — hand helper and an Omaha rules guide, Toby's own request · **Built, merged and deployed**

Toby asked for two live-table additions: (1) a hand-strength helper during a
live game — enter your hole cards and the board, see your best hand and what
you're drawing to (outs) — defaulting to Omaha but switchable to Hold'em; and
(2) animated instructions on how to play Omaha, since players occasionally
don't know the rules and it causes arguments at the table.

Scoped with Toby before building:
- **Privacy:** confirmed — each player enters their own hole cards AND the
  board privately on their own device. Nothing is sent to the server or
  stored; no realtime sync. This keeps hole cards unseeable by anyone else,
  and sidesteps needing any backend/DB work at all for HH1.
- **Depth:** confirmed — ship hand strength *and* outs/draws together in one
  build, not strength-only first as a smaller follow-up.

| # | Item | Notes |
|---|------|-------|
| HH1 | **Live hand-strength helper.** Private card entry (own hole cards + table cards), shows current best hand plus outs/draws. Omaha (exactly 2 of 4 hole cards) by default, switchable to Hold'em. Client-side only, no DB. | Needs a correctly-tested hand evaluator for both variants — this is the real complexity, not the UI. |
| HH2 | **Animated "How to play Omaha" guide**, reusing the How It Works demo pattern (looping Framer Motion demos already established there). Also reachable from the live game screen itself, not just buried in How It Works, since the point is settling table arguments mid-game. | Smaller, more self-contained than HH1. |

Built both in parallel, merged 19 Dec. The evaluator was checked live: entered
As Ks Qs Js with a Ts 9h 2d flop and confirmed by hand that "High Card, A" is
genuinely the correct current best (the forced 2d means no straight is live
yet), and that the three outs categories shown summed to exactly the 45 cards
left in the deck — a strong correctness check beyond the unit tests. The
Omaha rules guide and its live-game "Rules" links (host screen, phone's More
menu, and the spectator "watch" screen) were all confirmed in a local
preview. A small icon mix-up from the same day's stat-tile work (Profile's
Avg Buy-In showing a dollar sign, caught and fixed by Toby) rode along in the
same deploy.

---

## What's settled

- **Fixed and shipped, 15 Dec:** BUG1-BUG18, from Toby's own testing. All 18
  are live in production, same day. BUG7 (Cash Out busting the player) was
  the highest-priority fix — real money, live table, every game night.
- **Built, merged and deployed, 15-16 Dec:** every other approved item on
  this roadmap. Both tracks' full build order: Q1-Q5, M1, M3, M4, M5, R2,
  R3, R6, B11, B12, FB1, UX2-1, UX2-3, UI-2 through UI-14, CH1, CH2. FB1
  shipped named (Toby's call, via the app). CH1's migration (feedback
  status widened to 5 steps + admin public notes) is applied — the
  "Coming up" section is live, not just the code.
- **Built, merged and deployed, 16 Dec:** UX2-4 (visual demos on the "How it
  works" page) and UI-1 (chip-stack rework). UI-1 needed a real design pass
  with Toby — several SVG/CSS mockup rounds landed on a new side-on chip
  (flat elevation, curved bevelled checker edge, alternating rotation,
  shorter chip height) that fixes the "top-down view on a downward-hanging
  stack" problem for negative bars, applied to both positive and negative
  stacks on Home, Leaderboards and Stats. The blind-level timer
  (`ChipStackTimer`) and the How It Works page's live-table demo were then
  brought in line with the same new chip look too, so the whole app is
  visually consistent.
- **Only item left, and it needs Toby, not more autonomous building:**
  - **CCTV clip-capture** (replaces old R1) — scoped and confirmed
    feasible, but needs a design-first pass on the Home Assistant
    automation shape (for Toby to build/import) before any poker-tracker
    code, and testing needs Toby's actual camera.
- **Dropped:** L1 (tournament mode), L2 (H5's remainder, parked with it),
  M2 (IOU ledger), R4 (monthly digest), R5 (buy-in cap), UX2-2 (PWA
  shortcuts).
