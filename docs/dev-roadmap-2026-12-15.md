# Poker Tracker: next-month roadmap (15 December 2026)

**Status, 15 Dec:** Toby approved Q1-Q5 and M1-M5 — ready to build. Tournament
mode (L1) is rejected ("that's not how we play"); L2 was only worth doing
alongside L1, so it's no longer scheduled either. A second batch of ideas
(R1-R6) was added the same day at Toby's request for more options. Anything
still unticked below is proposed, not yet approved — tick a box to approve it.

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

## Medium (M) — a day-ish each, real design decisions · **Approved**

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

## Round 2 (15 Dec) — more ideas, at Toby's request

Grounded in a cash-game-only group (no tournaments): a few things the event
log and photo infrastructure already make cheaper than they look.

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| R1 | **Game-night photos.** Cheaper than it sounds: `game_photos` (storage path, caption, uploader) and its storage-bucket lockdown already exist from A1 — built and reserved, never wired up. Just needs an upload control on the live table or history page and a small gallery on the game history page. | Sonnet / low | A |
| R2 | **Chip-stack timeline chart.** A rough per-player stack-over-time line on the game history page, built from `game_events`' timestamped rebuys/busts (live since 14 Dec) — no new data needed, purely a new chart over what B10 already logs. | Sonnet / medium | B |
| R3 | **Win/attendance streaks.** "3-game win streak," "hasn't missed a night in 10 weeks" — shown on the profile page, derived from existing game history, no new tables. | Haiku / low | A |
| R4 | **Monthly settle-up digest.** An automatic end-of-month summary (push + Admin card) of what's still unpaid across the month's games, instead of relying only on the per-game nag. Reuses the existing settlement/ledger computation, just rolled up over a date range. | Sonnet / low | B |
| R5 | **Optional buy-in cap.** A per-game max-buy-in setting on Create Game, enforced with a friendly warning (not a hard block) on the live table's buy-in/rebuy controls — only for groups that want table-stakes-style limits. | Sonnet / low | A |
| R6 | **Informal side-bets for the night.** A lightweight "first to bust buys pizza"-style prop players can set before a session, resolved by the host afterwards. | Sonnet / medium | B |

**My take:** R1 and R3 are the cheapest, most clearly worth doing — R1 especially, since the hard part (schema + storage security) is already sitting there unused. R2 is a fun, cheap payoff now that the event log is live. R4 and R5 are solid quality-of-life. **R6 I'd flag the same way as M2 (the IOU ledger)** — fun, but it's the app growing past "poker tracker" into "general social-bet tracker." Worth a quick gut-check before building, not a hard no.

---

## Suggested running order

1. **Week 1:** B11 + B12 (carried over, already scoped) on Track A; Quick wins
   Q1-Q5 plus R1 and R3 (the two cheapest Round 2 items) split across both
   tracks, running in parallel across your two accounts.
2. **Week 2-3:** Medium items M1-M5 plus R2, R4, R5, one or two per track at
   a time, each reviewed and merged before the next starts (same
   worktree-per-task discipline as before).
3. **Open:** R6 (side-bets) and M2 (IOU ledger) — both flagged as possible
   scope creep. Worth a quick yes/no from you before they're scheduled,
   rather than assuming.

## What's settled

- **Approved, ready to build:** Q1-Q5, M1-M5, R1-R5.
- **Needs a quick yes/no first:** M2 (IOU ledger), R6 (side-bets) — same
  "is this still a poker tracker" question for both.
- **Rejected:** L1 (tournament mode). L2 (H5's remainder) parked with it.
