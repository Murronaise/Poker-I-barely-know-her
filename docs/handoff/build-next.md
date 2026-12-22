# Built: three changes Toby approved on 22 Dec 2026

Toby's words: "Build all three", after seeing the mock-ups. All three are live: voting and the
End Game list in 2.12.190, the Hand Helper in 2.12.191. Kept as a record of the plan.

- **Approved design:** `docs/handoff/ui-review-mockups.html` (made-up names). Sections:
  "Hand Helper", "Ending a game", "Voting". Its other sections are NOT approved.
- **Base branch:** `visual-round-2`, not `main`. It holds the finished but unpushed
  2.12.188 and 2.12.189, and touches the same files.
- **No database changes** are needed for any of the three.
- **Helpers:** one Sonnet helper per piece, each in its own worktree, told to read only
  "For every piece" and its own section. Three at once has used most of a 5-hour window
  before, so run one or two at a time and check usage in between.

## For every piece

- Read `AGENTS.md`. Keep the dark felt-and-rail look and smooth entrances; respect
  `useReducedMotion`.
- Judge at 375x812, then 412 wide. No sideways scroll. No text under 12px in anything
  added or rebuilt. Main tap targets about 44px.
- `.env.local` is the PRODUCTION database: don't run the app against it to test voting,
  games or chip requests. Helpers use unit tests (vitest, node, `src/**/*.test.ts`).
- Put the logic in small pure files with tests. Don't touch `src/lib/changelog.ts`.
- Finish with `npm run check -- --skip-build`, then commit on your own branch.

## 1. Voting when signed out

**Today:** a signed-out tap on Yes closes the sheet and `applyVote`
(`src/app/games/poll/PollsCalendarClient.tsx`, about line 339) says "You must be logged in
to vote." There's no way to log in from there, and the answer is lost.

**Wanted:** tap an answer, land on a log-in page that says what it's saving, then come
straight back to that night with the vote saved, the usual message and Undo.

1. New `src/lib/pending-vote.ts` with tests: save, read and clear
   `{ optionId, date, response, at }` in localStorage (`pt:pendingVote`), with the storage
   and the time passed in. Good for 60 minutes; anything expired or malformed reads as
   null. Also `pendingVotePath(v)` (`/games/poll?date=YYYY-MM-DD`) and a label
   ("your Yes for Friday 8 January").
2. `PollsCalendarClient`, where `VoteSheet` gets `onVote` (about line 998): if the sign-in
   check has finished and nobody is signed in, save the answer and go to
   `/login?next=<that path>`.
3. On return, once `me` and the calendar have loaded and the page's `?date=` matches the
   saved date: clear the saved answer first, then
   `applyVote(option.id, { kind: "set", response })` with the same message and Undo as
   `handleVote`. Find the night by id, then by date. Run once only.
   - Same answer already there (`planVoteChange` gives "none", so `applyVote` returns
     null): say "You're already a Yes for ...".
   - Night no longer in the calendar: say so. Save failed: open that night's sheet again.
4. `VoteSheet`: signed-out line becomes "Tap your answer, then log in to save it."
5. `src/app/login/page.tsx`: when the saved answer matches `next`, subtitle "Log in to save
   your Yes for Friday 8 January" and button "Log in and vote". With no `next` but a saved
   answer (arrived from a confirmation email), go to its path. In both cases skip
   `markFreshLogin()`, or the "Quick RSVP" pop-up covers the calendar later. Pass `next`
   on to the "Sign up" link.
6. `src/app/signup/page.tsx`: after a sign-up that logs straight in, go to `next` if there
   is one (through `safeNext`), otherwise `/account` as now. Pass `next` to its "Log in" link.
7. The floating "Sign in" card (`SignInNudge`, z-58) sits on top of the vote sheet (z-50)
   and covers names. It must not. The tab bar is z-50, so keep its spacing working.

**Don't** put the answer in the link. A link that votes by itself would vote for anyone who
opened it. The link carries only the date; only a tap on that device can vote.

## 2. Hand Helper

Files: `src/app/games/[id]/_live/HandHelperSheet.tsx`, `CardPickerSheet.tsx`,
`PlayingCard.tsx`, `LiveGameBoard.tsx`, `src/components/LiveSpectatorBoard.tsx`,
`src/lib/poker-hand.ts`. The poker maths there is right (checked on 40,000 hands).

1. **Everyone can open it.** `SpectatorRedirect` sends players to the watch screen, which
   has no Hand Helper. Add a button beside "Count your chips" in `LiveSpectatorBoard`. Keep
   the cards in that component's memory (state above its early returns) so closing the
   sheet doesn't lose them. Never store or send them: Toby's rule is that cards stay on the
   player's own phone.
2. **The picker stays open.** Dock the suit row at the bottom of the sheet. Tap a suit, tap
   a card, and it fills the next space. Keep the ranks open while still on the same stage
   (own cards, or flop). Keep hold-and-slide exactly as it feels now. Don't bring back the
   old 52-card grid; Toby asked for it to go. A full hand is 18 taps at most.
3. **Tap any card to change or remove it.** The draft becomes slots that can have gaps
   (`(Card | null)[]`). Switching Omaha/Hold'em keeps the board and the first two cards.
   Undo removes the last card entered. "Next hand" appears at the end, and a smaller "New
   hand" is always available, as people fold.
4. **Fix the blank enlarged card.** `PlayingCard` uses `AnimatePresence mode="wait"`, so
   the new card waits for the old one to leave. Give the sliding preview a still version.
   How It Works also uses `PlayingCard`: optional props only, same default look.
5. **Say what the hand is:** "Straight, king high", with its cards in order and your own
   marked green.
6. **Explain the Omaha trap:** `omahaTrap(hole, board)` with tests. If the best five of all
   nine cards is a higher type than the true Omaha hand, say so. K♠ A♥ Q♦ 7♣ with
   9♥ J♥ 5♥ 10♠ 2♥ is a straight: "Looks like a flush, but isn't. It would use only one of
   your own cards. In Omaha it's always exactly two."
7. **A real chance to win** replaces the strength bar and works before the flop. New
   `src/lib/poker-odds.ts`, starting from `five`, `run`, `best` and `simulate` in the
   mock-up. Tests: agrees with `evaluate5` on 20,000+ random hands; seeded random numbers;
   Hold'em aces against one random hand is about 85%; no card dealt twice; a tie counts
   as a share. Run it in slices (about 400 deals, up to 4,000) that stop when the cards
   change, so a slow phone never freezes.
   - Opponents 1 to 8, starting from players still in minus one (watch screen:
     `summary.inCount - 1`).
   - "Someone may have" (top 3, how often at least one opponent is ahead now) and "You could
     still get" (top 3 better types by the river) come from the same run. They replace
     "Could lose to" and "Drawing to", whose counts included cards that don't help. If
     `boardThreats` finds nothing: "Nobody can beat this right now."
   - Toby was told a win chance is a matter of taste. Keep it easy to remove.
8. **Cover:** turns your cards and the answer face down; press and hold to peek.
9. In `LiveGameBoard`, add `showHandHelper` to the keyboard-shortcut guard. Today Space on
   a suit button starts or pauses the host's clock.

**Done when**, at 375x812, the cards, the answer and the suit row fit without scrolling at
each stage, for the host and on the watch screen.

## 3. End Game opens a count-up (host only)

**Today:** `calculateResults` in `LiveGameBoard.tsx` (about line 969) shows a red message if
a cash-out is missing. Cash-outs are typed down a page over three screens long.

**Wanted:** one sheet listing everyone, with what's still to count at the top.

1. End Game: nothing missing and it balances → the existing `EndGameConfirmDialog`, as now.
   Anything else → the new `CountUpSheet`. Keep the "mismatch" sound when everyone is in
   but it doesn't balance.
2. The boxes are the table's own cash-out boxes: use `displayMoney`, `setPlayerInput`,
   `clearDraft`, `commitCashOutChange`, `bustPlayer` and `undoBust`. No second copy of the
   amounts, so closing the sheet loses nothing and the cloud copy stays right.
3. New `countUp.ts` with tests, in whole pence, food left out: pot, counted, left, who's
   blank, and the state.
   - Still going: "£62.50 still to count, out of £200" with a bar.
   - Too much: red, "£4.00 too much. Check the last few you typed."
   - Everyone in but short: red, "£4.00 missing. One of these is wrong."
   - Balanced: "All £200 counted", and End game lights up, leading to the usual check.
   - One person blank: "Should come to £12.50" beside them. Never fill it in for him; the
     point is to catch a miscount.
4. Keep the total in view while typing (a phone keyboard hides half the screen). Players
   still in come first, those already out last. Fix the order when the sheet opens. Enter
   goes to the next empty box. Each blank row has a Bust button; those out have Undo.
5. **Players' own counts: keep Toby's rule from 14 December.** He always counts the chips
   himself, and a player's number only counts once the two match. The mock-up's "Use their
   £41.00" button breaks that, so don't build it. Show "Sent £41.00. Check it", which opens
   the existing recount for that player; a match fills the box.
   - Call `usePendingChipRequests` once in `LiveGameBoard` and pass the list to both
     `ChipRequestsPanel` and the new sheet. The panel sits inside the `<aside>`, so its
     dialog needs to open above the new sheet (a portal to `document.body` is safest).
6. **The last-resort even split stays**, with its before-and-after preview. When everyone
   is in but it doesn't balance, a quiet "Split £4.00 evenly instead (last resort)" opens
   `ChipMismatchSheet` at that preview. Don't change `rescaleEvenlyPence`.
7. Add the sheet to Escape and to the keyboard-shortcut guard.

## Afterwards (main session)

1. Review each piece, with most care on section 3 (money) and the vote coming back in
   section 1. Merge into `visual-round-2` and run `npm run check`.
2. Try all three on a private copy, never the live database. The scripts from the review
   are in `C:\Users\rebel\AppData\Local\Temp\claude\s\207819733517\scratchpad\review`
   (`backend.mjs` is a stand-in database, `run.mjs` starts it). They may be gone after a
   restart. `data.json` there holds real names, so never commit it.
3. Changelog 2.12.190: voting and the Hand Helper for players, the count-up `adminOnly`.
4. Show Toby screenshots, say that the players'-count button differs from the mock-up and
   why, then ask to push 2.12.188, 2.12.189 and 2.12.190 together.
