# Poker Tracker: next-month roadmap (15 December 2026)

**Status, 15 Dec:** Toby approved Q1-Q5 and M1-M5 — ready to build. Tournament
mode (L1) is rejected ("that's not how we play"); L2 was only worth doing
alongside L1, so it's no longer scheduled either. A second batch of ideas
(R1-R6) was added the same day: R2/R3/R6 approved, R4/R5 dropped, and R1
turned out to be a bigger, more interesting idea than first proposed — see
below. Anything still unticked below is proposed, not yet approved.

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

## Medium (M) — a day-ish each, real design decisions · **M1/M3/M4/M5 approved, M2 still open**

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| M1 | **Guest / one-off player support.** Let an unregistered friend-of-a-friend play one night — tracked in that game's buy-in/cash-out and rebuy log like anyone else, but with no account, no push, no lifetime stats. Needs a small schema addition (a guest marker on `game_players`) and UI for "add a guest" on the live table. | Sonnet / medium | A |
| M2 | **Casual IOU ledger.** A lightweight "Kai owes Toby £15 (not poker)" entry players can log and settle through the same tick-off UI as game settlements, kept clearly separate from the money ledger (`ledger.ts`). New table, admin or self-entry with confirmation from the other side. | Sonnet / medium | B |
| M3 | **Lightweight reactions on a finished game.** A row of emoji reactions (👍🔥😂) under the results screen — pure social glue, new table + RLS, no moderation needed for a 9-person friend group. | Sonnet / medium | A |
| M4 | **Admin attendance analytics.** "Who hasn't played in N weeks," turnout by day-of-week, a simple trend line — entirely derivable from existing `games`/`game_players` data, no new tables. | Sonnet / medium | B |
| M5 | **Multi-host support.** `is_admin` is already a plain per-row boolean (checked: no code assumes exactly one admin) — this is really just a safe Admin UI to grant/revoke a second trusted player's admin flag, instead of needing SQL. Worth doing if you ever want someone to co-host when you can't make it. | Sonnet / medium | B |

**My take:** M1 and M3 are the most "fun" ones — guest support in particular closes a real gap (a friend-of-a-friend playing tonight currently has no clean path). M4 and M5 are useful admin plumbing, lower excitement but genuinely useful. M2 (IOU ledger) is the one I'd sanity-check with you first — it's scope creep beyond "poker tracker" into "general ledger with friends," which might be more than you want this app to be.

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

## R1, reconsidered — live camera clip capture (Tapo CCTV)

Toby's actual ask: a Tapo camera will hang above the table, and the one piece
of media worth having is **saving a clip of a big win**, not manual photo
uploads. This is a genuinely different, bigger item than the original R1 —
it depends on home hardware/network, not just app code, so it needs scoping
before any build estimate means anything. Researched before writing this:

- **No official Tapo API for pulling clips.** Everything that exists is
  community-built: [pytapo](https://github.com/JurajNyiri/pytapo) (an
  unofficial local-network library) and the
  [HomeAssistant-Tapo-Control](https://github.com/JurajNyiri/HomeAssistant-Tapo-Control)
  custom component, which has a "Media Sync" feature that downloads
  recordings and fires an event ([community thread](https://community.home-assistant.io/t/custom-component-tapo-cameras-control/231795)).
- **RTSP/local-network access needs a wired camera.** TP-Link's own guidance
  ([ONVIF/RTSP for NVR/NAS](https://community.tp-link.com/us/home/kb/detail/412794))
  says RTSP/ONVIF is generally only available on mains-powered models —
  battery Tapo cameras won't expose a local stream to save power. A
  ceiling-mounted camera is very likely mains-powered, which is the good case
  here, but worth confirming the exact model before committing to a build.
- **The app can't talk to the camera directly.** Poker Tracker runs on
  Vercel; Toby's camera is on his home network. Any version of this needs a
  small bridge running at home (even a Raspberry Pi, an always-on PC, or a
  NAS) that can reach the camera locally — the cloud app can't skip this.

**Realistic shape of the feature**, if it goes ahead:
1. A home bridge (most practically: Home Assistant + the Tapo Control
   component, since that's the maintained, documented path — a bespoke
   pytapo script is possible but more fragile and more code to maintain).
2. When a "big win" fires in the live table (a bust past some threshold, or
   just every bust — needs a product decision), the app writes a small
   "clip request" row (game id, player, timestamp) to Supabase.
3. The home bridge polls that table, finds the matching local recording
   around that timestamp, trims it, and uploads the resulting clip to
   Supabase Storage (reusing `game_photos`' shape, extended for video).
4. The app shows a "Watch the clip" button next to that moment on the
   results screen / event log.

**My honest take:** this is a real "Large, investigate first" item, not a
quick win — most of the uncertainty is in Toby's own home setup (camera
model, whether he's willing to run Home Assistant or similar at home), not
in the poker-tracker codebase itself. Before any code gets written, worth
confirming: (1) the exact Tapo model and whether it's mains-powered, (2)
whether Toby already runs or is willing to run Home Assistant (or similar)
at home, and (3) what should count as a "big win" worth clipping. I'd treat
this as its own dedicated stretch once those are answered, not something to
slot into the Quick/Medium batches below.

---

## Suggested running order

1. **Week 1:** B11 + B12 (carried over, already scoped) on Track A; Quick wins
   Q1-Q5 plus R3 (the cheapest Round 2 item) split across both tracks,
   running in parallel across your two accounts.
2. **Week 2-3:** Medium items M1, M3, M4, M5 plus R2 and R6, one or two per
   track at a time, each reviewed and merged before the next starts (same
   worktree-per-task discipline as before).
3. **Needs your answers before scheduling:** the CCTV clip-capture idea
   (camera model, whether you'll run a home bridge, what counts as a "big
   win") and M2 (the IOU ledger — still an open "is this still a poker
   tracker" question, not yet answered either way).

## What's settled

- **Approved, ready to build:** Q1-Q5, M1, M3, M4, M5, R2, R3, R6.
- **Needs more scoping/an answer first:** the CCTV clip-capture feature
  (replaces old R1), M2 (IOU ledger).
- **Dropped:** L1 (tournament mode), L2 (H5's remainder, parked with it),
  R4 (monthly digest), R5 (buy-in cap).
