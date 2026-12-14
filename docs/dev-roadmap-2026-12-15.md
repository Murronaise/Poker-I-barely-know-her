# Poker Tracker: next-month roadmap (draft, 15 December 2026)

Everything below is a **proposal for Toby to approve, edit or reject** — same
spirit as `docs/site-review-2026-12-11.md`'s checkboxes. Nothing here has been
built. Tick a box to approve an item; strike one out to drop it.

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

## Quick wins (S) — cheap, low-risk, good first batch

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| Q1 | **Player nickname/tagline.** One free-text field per player (host- or self-set), shown under their name on the TV, leaderboards and share posters. Was dropped from the original review as "speculative" — now that everything else is polished, this is a cheap bit of banter. | Haiku / low | A |
| Q2 | **"Personal best" push nudge.** When a player's result that night beats their own all-time biggest single-night win, send them a one-off congratulatory push. Reuses `StatsClient.tsx`'s existing per-player win computation. | Sonnet / low | A |
| Q3 | **Self-service "export my data."** A player downloads their own game history + payment history as CSV, separate from Admin's full export (A4). Small, mostly reusing existing queries scoped to one player. | Haiku / low | B |
| Q4 | **Snooze on the "You owe £X" chip.** Right now it's just visible or dismissed; add a "remind me tomorrow" option instead of only on/off. | Sonnet / low | A |
| Q5 | **Admin control for auto-confirm's quorum and window.** `DEFAULT_MIN_PLAYERS` and `AUTO_CONFIRM_WINDOW_DAYS` are hardcoded constants today (`src/lib/auto-confirm.ts`). A tiny Admin settings row would let you tune these without a code change — useful since the group's size might drift. | Sonnet / low | B |

**My take:** all five are genuinely cheap and low-risk. Q1 and Q2 are pure fun/engagement; Q3-Q5 are small quality-of-life. I'd do all five in one sitting if you want a quick confidence-building batch.

---

## Medium (M) — a day-ish each, real design decisions

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| M1 | **Guest / one-off player support.** Let an unregistered friend-of-a-friend play one night — tracked in that game's buy-in/cash-out and rebuy log like anyone else, but with no account, no push, no lifetime stats. Needs a small schema addition (a guest marker on `game_players`) and UI for "add a guest" on the live table. | Sonnet / medium | A |
| M2 | **Casual IOU ledger.** A lightweight "Kai owes Toby £15 (not poker)" entry players can log and settle through the same tick-off UI as game settlements, kept clearly separate from the money ledger (`ledger.ts`). New table, admin or self-entry with confirmation from the other side. | Sonnet / medium | B |
| M3 | **Lightweight reactions on a finished game.** A row of emoji reactions (👍🔥😂) under the results screen — pure social glue, new table + RLS, no moderation needed for a 9-person friend group. | Sonnet / medium | A |
| M4 | **Admin attendance analytics.** "Who hasn't played in N weeks," turnout by day-of-week, a simple trend line — entirely derivable from existing `games`/`game_players` data, no new tables. | Sonnet / medium | B |
| M5 | **Multi-host support.** `is_admin` is already a plain per-row boolean (checked: no code assumes exactly one admin) — this is really just a safe Admin UI to grant/revoke a second trusted player's admin flag, instead of needing SQL. Worth doing if you ever want someone to co-host when you can't make it. | Sonnet / medium | B |

**My take:** M1 and M3 are the most "fun" ones — guest support in particular closes a real gap (a friend-of-a-friend playing tonight currently has no clean path). M4 and M5 are useful admin plumbing, lower excitement but genuinely useful. M2 (IOU ledger) is the one I'd sanity-check with you first — it's scope creep beyond "poker tracker" into "general ledger with friends," which might be more than you want this app to be.

---

## Large (L) — real token cost, needs a mockup first, one at a time

| # | Item | Model / effort | Track |
|---|------|-----------------|-------|
| L1 | **Tournament / knockout mode.** A second game type alongside the existing cash-game live table: elimination order, placements, a prize structure instead of a cash-out number. This is a genuinely new game mode, not an extension — new state machine, new results screen, new share poster variant. | Opus / high, design mockup first | Solo |
| L2 | **Finish H5's remainder.** The "add a player mid-game" and "host tools" blocks still live inside `LiveGameBoard.tsx`. Only worth doing as part of another live-table change (like L1), not on its own — bundling avoids touching that file twice. | Sonnet / high | Solo (pairs with L1) |

**My take:** I'd hold off on both unless you specifically want a tournament format — for a casual monthly cash game, this is the one proposal in this whole list I'd genuinely question before starting. It's real effort for a feature the group might never ask for. If you do want it, do it as its own dedicated stretch (like H5 got), not squeezed alongside other work.

---

## Suggested running order

1. **Week 1:** B11 + B12 (carried over, already scoped) on Track A; Quick wins Q1-Q5 split across both tracks, running in parallel across your two accounts.
2. **Week 2-3:** Medium items M1-M5, one or two per track at a time, each reviewed and merged before the next starts (same worktree-per-task discipline as before).
3. **Week 4+, only if wanted:** L1 (tournament mode), solo, design-mockup-first, exactly like H5 and F10 got treated. Confirm you actually want this before any code gets written.

## What I'd cut if you want a shorter list

If a month feels like too much: keep Q1, Q2, Q5, M1, M4 and drop the rest for
now. Those five are the highest value-to-risk ratio of everything proposed
here — a nickname field, a nice push moment, tunable auto-confirm, guest
support, and attendance visibility.
