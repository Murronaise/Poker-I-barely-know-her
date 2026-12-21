# Handoff — 21 December 2026, evening (Claude Desktop, Sonnet 5)

## Live state

- Live site version: **v2.12.178** (confirmed live after a push earlier today).
- Local `main` is **2 commits ahead of `origin/main`, NOT pushed**:
  - `c0390e4` "Fix Hand Helper threat descriptions to verify, not just pattern-match" — adds changelog entry v2.12.179, full `npm run check` passed, live-verified in browser.
  - `3e08fb6` "WIP: require grounding, not just exhaustiveness, for threat wildcards" — **no changelog entry yet**, and `npm run check` (eslint/build/tsc) has **not been re-run** since this edit — only `npx vitest run src/lib/poker-hand.test.ts` (33/33 pass) and manual browser checks on 5 constructed hands.
- Do not push to `origin/main` without the user's explicit "Push it" — standing rule, no exception.

## In progress: Hand Helper "Could lose to" threat-description bugs

Toby has been live-testing the Hand Helper's "Could lose to" feature (in `src/lib/poker-hand.ts`, rendered by `src/app/games/[id]/_live/HandHelperSheet.tsx`) and finding real bugs in how it describes threats, on top of an earlier fix this session that made it catch same-category-but-bigger hands (already pushed, v2.12.178).

**Bug chain found this session, in order:**

1. **Original bug (fixed, pushed, v2.12.178):** `boardThreats()` only flagged a strictly higher hand *category* (e.g. quads beating a full house), missing a bigger hand of the *same* category (e.g. a bigger full house). Fixed by comparing full hand value via `compareHandValues()` instead of category alone.

2. **Second bug (fixed locally, NOT pushed, commit `c0390e4`):** `describeThreat()`'s "Anyone holding a `<rank>`" / "Any two `<suit>`" wildcard descriptions only checked that the combos *already known* to qualify happened to share a rank/suit — not that *every* unseen card of that rank/suit actually beats the current hand regardless of its partner. On a board that pairs twice (e.g. 8-8 and 6-6), this let it claim "anyone holding an 8" beats a full house of eights-full-of-fives, when only an 8 paired with a 6 actually does (paired with a dead card it's just trips). Fixed by adding an exhaustive check: every possible partner for the candidate rank/suit must independently reach the target category and beat the current hand. Also fixed "a 8"/"a Ace" grammar → "an 8"/"an Ace".

3. **Third bug (fixed locally, NOT pushed, commit `3e08fb6`, "WIP"):** The exhaustive check from fix #2 isn't sufficient on its own — it lets a rank that merely *guarantees some improvement* get credited to a bucket it never actually lands in. Example: on a board with a lone King, holding a King always makes **at least** a pair (board already supplies one King) — so "anyone holding a K" trivially passes the "every partner beats current" check *even for the "High Card" bucket*, despite no King-combo ever actually staying at High Card (it always escalates to Pair or better). Found live-testing a constructed hand (A♥2♠3♣4♦ vs K♥Q♥J♥10♥9♠ — board drips with straight/flush potential), where both the "High Card" and "Pair" threat rows wrongly said "Anyone holding a K". Fixed by requiring the rank/suit to also be *grounded*: it must appear in literally every real qualifying combo already grouped into that bucket (this was the original pre-existing check, before fix #2 accidentally dropped it while adding the exhaustive check).

**Tested, all correct after fix #3** (5 hands Toby gave to preview, screenshots already sent to him):

| # | Hole | Board | Result |
|---|---|---|---|
| 1 | A♥2♠3♣4♦ | K♥Q♥J♥10♥9♠ | High Card; ceiling Straight Flush; 6 threat tiers, all correctly worded (no more false "Anyone holding a K") |
| 2 | 4♣5♣9♦9♠ | A♣2♣3♣K♥Q♥ | Steel Wheel (A-low Straight Flush) — correctly "the nuts", zero threats |
| 3 | K♠K♥2♣3♦ | K♦A♠A♥7♣7♦ | Kings full of Aces; Full House + Quads threats, correctly worded |
| 4 | A♠K♦Q♣J♥ | 8♠8♥8♦5♣2♠ | Trips (board's own 8s); Full House + Quads threats — "Anyone holding an 8" here is **correct** (board already shows 3 eights, so any 4th is a genuine floor guarantee) |
| 5 | 9♠8♠2♥3♦ | Q♠J♠10♠7♠2♣ | Queen-high Straight Flush; single correct threat "K♠ with A♠" (the Royal) |

## Waiting on Toby

- Whether to push `c0390e4` + `3e08fb6` (2 commits, local `main` only) to `origin/main`.
- Before pushing `3e08fb6` specifically, it needs: a regression test for the King/High-Card scenario (hand #1 above is a ready-made test case), and a full `npm run check` run (eslint/build/tsc — only vitest has been run against it so far).
- `3e08fb6`'s commit message is deliberately titled "WIP" and has no changelog entry yet — add one (type `"fix"`) once it's verified, following the same style as the v2.12.179 entry already in `src/lib/changelog.ts`.

## Next steps (in order)

1. Add a regression test to `src/lib/poker-hand.test.ts` using hand #1 above (A♥2♠3♣4♦ vs K♥Q♥J♥10♥9♠): assert the "High Card" bucket's reason is NOT "Anyone holding a K" (and isn't a vacuous/wrong wildcard in general).
2. Run full `npm run check` (`rm -rf .next && npm run check`) and fix anything that surfaces.
3. Add a changelog entry (type `"fix"`) for the grounding bug, in the same spirit as the existing v2.12.179 entry two above it.
4. Re-verify live in browser if anything changed.
5. Ask Toby "Push it?" before pushing — do not push unannounced.

## Watch out

- **Port 3200 / `poker-tracker-prod` launch config runs a PRODUCTION build** (`npm --prefix poker-tracker run start`), not dev mode — it does **not** hot-reload. If you edit `poker-hand.ts` and the browser preview doesn't reflect the change, you're looking at a stale build: run `npm run build` in `poker-tracker/` and restart the preview server. (There's also a confusingly-identically-named `poker-tracker-prod` entry in `poker-tracker/.claude/launch.json` that runs `npm run dev` instead — which one wins depends on which directory's `launch.json` the tool reads, which varies with the session's current working directory. If in doubt, check `preview_logs` for the literal command line — "next start" means stale/production, "next dev" means live-reloading.)
- The Hand Helper has **no localStorage** — it's pure in-memory React state, cleared on page reload. To drive it quickly without 3 clicks per card via the UI, I used a small `window.__enterHand([[rank, suit], ...])` JS helper (defined via `javascript_tool`, see this session's transcript) that clicks "Add card" → suit (by `aria-label`) → rank (by `aria-label`, format `"${rank} of ${suit}"`) for each card in sequence, awaiting each click. Rank/suit buttons are matched by `aria-label`, not visible text (visible text on "Add card N" is just a bare "+").
- This is the **second** round of "the threat-description heuristic was cleverer than it was correct" — the pattern to watch for in any future touch of `describeThreat()`: a blanket "Anyone holding a `<rank>`" claim needs BOTH (a) grounding (every real member of this bucket actually has that rank) AND (b) exhaustiveness (every possible card of that rank, with any partner, truly belongs in this bucket or higher) — either alone is insufficient, as this session found twice.
- There are ~100 pre-existing leftover worktrees under `.claude/worktrees/` and sibling `wt-*` folders at the parent-directory level, from many past dispatched-agent batches. This is normal/expected clutter from the visual-redesign project (now complete) — leave them, don't clean up.

## Leftover worktrees/branches

Nothing new from this session (no worktree was created — all work happened directly on `main`). The large pre-existing pile of `wt-*` folders and `.claude/worktrees/agent-*` entries predates this session and is unrelated.
