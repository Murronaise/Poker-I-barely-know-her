# Poker Tracker: next-month roadmap (15 December 2026)

**Status, 15 Dec:** Toby approved Q1-Q5, M1/M3/M4/M5, and R2/R3/R6 — all
ready to build. Tournament mode (L1, and L2 which only paired with it) is
rejected. R4/R5 are dropped. R1 turned into a bigger idea — live camera clip
capture from a Tapo CCTV above the table — researched, then confirmed
feasible with Toby (camera, home bridge, and trigger logic all settled); see
its own section below. M2 (the IOU ledger) is **dropped** — keeps the app
scoped to poker rather than becoming a general ledger with friends. A third
batch (Round 3) adds a feedback mechanism (FB1) and three more UI/UX ideas
(UX2-1 to UX2-3), proposed and awaiting Toby's review.

## Where this comes from

The original review (`docs/site-review-2026-12-11.md`) is now fully worked
through: every Must/Should item is shipped and live, and Toby closed out the
remaining Nice-tier items on 15 Dec except two:

- [ ] **B11** — Pay-winners should net off what they owe you (carried over)
- [ ] **B12** — Make the stats agree: name merges + break-even nights (carried over)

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
| Camera model | Mains-powered, pan-tilt (C200/C210/C225 class) — local RTSP/ONVIF should be available. |
| Home bridge | **Already exists** — Toby already has the camera hooked into Home Assistant. Removes the single biggest unknown. |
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

## Round 3 (15 Dec) — feedback mechanism and more UI/UX, at Toby's request

### Feedback — a way for players to tell Toby something

Nothing like this exists today (checked — no `feedback` table, no form anywhere).

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| FB1 | **In-app "Send feedback."** A small entry point (Account page, or a persistent icon) opens a short sheet: free-text message, optional category (bug / idea / other), submitted against a new `feedback` table (RLS: insert your own row only). An Admin inbox page lists every submission newest-first with a "mark seen/done" toggle, and Toby gets a push when a new one lands (reusing the existing push pipeline). | Sonnet / medium | A |

**One decision only Toby can make: named or anonymous?** Attributed feedback (shows who sent it) lets Toby follow up ("what did you mean by X?") — natural for a 9-12 person friend group who already know each other. Anonymous might get more honest criticism but removes the ability to ask a follow-up. **My recommendation: named** — this group doesn't need the social distance an anonymous box is usually for, and losing the ability to close the loop with someone seems like the bigger cost. Flag if you'd rather go anonymous (or offer a choice per submission).

### UI/UX, round 2

The original UX review (`docs/review-2026-12-11/ux.md`, 27 items) is **fully
shipped** — every one of UX-1 through UX-27 is checked off in the backlog
(`E1`-`E11` and others). So these are genuinely new, not leftovers. Checked
first for overlap with what's already built: pull-to-refresh and a haptic
buzz already exist sitewide (`PullToRefresh.tsx`), and money already shows a
proper +/− sign, not just colour, so a few ideas I'd otherwise have
suggested are dropped as already done.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| UX2-1 | **Haptic feedback on live-table money taps.** Rebuy, bust, confirm-payment already have the visual feedback; a short `navigator.vibrate()` buzz (same pattern `PullToRefresh.tsx` already uses) on each gives a tactile confirmation for a host tapping one-handed at the table. | Haiku / low | A |
| UX2-2 | **PWA home-screen shortcuts.** `manifest.webmanifest` has no `shortcuts` entry today. Add "Start Game" and "My Balance" as long-press shortcuts on the installed app icon — a couple of lines of manifest JSON plus two routes that already exist. | Haiku / low | B |
| UX2-3 | **A short first-run tour for brand-new signups.** UX-11 (shipped) fixed *where* a new friend lands after signing up, but there's still no explanation of the app's own concepts — calendar voting, auto-confirm, what "owing" means. A skippable 3-card tour (voting, auto-confirm, balance) on first login would close that gap. | Sonnet / medium | B |

**My take:** FB1 is the one with real value — a feedback channel genuinely doesn't exist and is cheap to build. UX2-1 and UX2-2 are tiny, low-risk polish. UX2-3 is the only one I'd call a judgment call: the app already explains itself reasonably well page-by-page, so a dedicated tour is more "nice" than "needed" — happy to build it, but it's the one I'd cut first if the list needs trimming.

---

## Suggested running order

1. **Week 1:** B11 + B12 (carried over, already scoped) on Track A; Quick wins
   Q1-Q5 plus R3, UX2-1, UX2-2 (the cheapest items) split across both tracks,
   running in parallel across your two accounts.
2. **Week 2-3:** Medium items M1, M3, M4, M5 plus R2, R6, FB1 and UX2-3, one
   or two per track at a time, each reviewed and merged before the next
   starts (same worktree-per-task discipline as before).
3. **Week 3-4, solo:** the CCTV clip-capture feature — design-first pass on
   the HA automation shape, then the two new API routes, the `game_clips`
   table, and playback UI. Run alone, not split across Track A/B, since it
   needs Toby's own camera to test against.

**Still open:** whether FB1's feedback should be named or anonymous
(recommendation: named).

## What's settled

- **Approved, ready to build:** Q1-Q5, M1, M3, M4, M5, R2, R3, R6.
- **Proposed, awaiting your review:** FB1 (feedback — one small decision
  needed, see above), UX2-1, UX2-2, UX2-3.
- **Confirmed feasible, scoped, ready to design:** the CCTV clip-capture
  feature (replaces old R1) — camera, bridge and trigger logic all confirmed
  with Toby on 15 Dec.
- **Dropped:** L1 (tournament mode), L2 (H5's remainder, parked with it),
  M2 (IOU ledger), R4 (monthly digest), R5 (buy-in cap).
