# Handoff — 22 December 2026, just after midnight (Claude Desktop, Opus 5.6)

## Live state

- Live site: version 2.12.187 (`main` at `937ad21`), pushed and deployed.
- Finished and tested but NOT pushed: 2.12.188 (visual tidy-ups), 2.12.189 (visual
  round 2) and 2.12.190 (voting before log-in, the End Game list). They're on branch
  `visual-round-2`, which is checked out in this folder. The last full check on
  `9d184a7` passed: build, 808 tests, lint and types. Only the changelog and
  `docs/handoff` have changed since.

## In progress

- Toby asked for a review of the UI and the Hand Helper. It's done and was given to him in
  chat with mock-ups. He then said **"Build all three"**: voting when signed out, the Hand
  Helper, and an End Game count-up.
- He then said "Carry on, use the limit" (it resets at 02:20 on 22 December), so the main
  session built two of them itself, straight onto `visual-round-2`:
  - **Voting when signed out: done.** Tried at 375px on a private copy: tap Yes, log in, the
    vote lands, Undo takes it back, and a reload doesn't cast it again.
  - **End Game count-up: done.** Tried the same way with seven players: typing, busts, a
    player's sent count with the host's recount, too much, missing, the even split and its
    Cancel, and a balanced finish up to "End the game?".
  - **Hand Helper: only the sums are done** (`04cf326`), with tests. Nothing on screen uses
    them yet. In `src/lib/poker-odds.ts`: `startOdds(...).deal(400)` in slices. In
    `src/lib/poker-hand.ts`: `omahaTrap`, `layOut`, and `describeHand` in plain words.
- **New request from Toby on 22 December:** "Improve the how it works page, expand on it and
  improve the animations". Not started. Show him a design before building it.
- The plan for all three is in `docs/handoff/build-next.md`. The approved design
  is `docs/handoff/ui-review-mockups.html`; only its first, second and fourth sections
  (Hand Helper, ending a game, voting) are approved.
- The review's other suggestions are in that chat only. He hasn't approved them, so don't
  build them or add them to the roadmap docs.

## Waiting on Toby

- "Push it" for 2.12.188, 2.12.189 and 2.12.190 together. He was asked on 22 December
  once 190 was finished; before that he said "Not yet".
- Not tested for voting: signing up with a new account (the link back is carried through,
  but only logging in was tried), and either new screen on a real phone.
- A practice game on two phones, and trying the recap on his own phone, before Friday
  25 December.
- Whether the "Tonight" host screen needs a real "not live yet" state, or should be a step
  in creating a game.

## Next steps

1. Check the plan usage, then build the rest of the Hand Helper from section 2 of
   `build-next.md` (point 9 and the sums are done). Try it on a private copy at phone size.
2. Run `npm run check`, add its changelog entry, and ask Toby to push everything together.
3. Design a better How It Works page (more in it, better animations) and show him first.

## Watch out

- The page's `<main>` is its own layer, under the site's top bar. A tall sheet inside it
  gets its title and Close button covered, so attach sheets to `<body>` with
  `createPortal`, as `CountUpSheet` does. The Hand Helper sheet still needs this.
- Start new branches from `visual-round-2`, not `main`.
- The mock-up's "Use their £41.00" button breaks Toby's 14 December rule that he always
  recounts a player's chips. `build-next.md` says what to build in its place.
- `AGENTS.md` shows as changed because `next dev` rewrites it, and `.claude/launch.json` is
  untracked. Leave both out of commits.
- Port 3200 (`poker-tracker-prod`) runs a production build, so rebuild and restart it to
  see changes.
- `git worktree remove` can fail with "Filename too long". Remove the `node_modules` link
  first, and look at what's left before deleting anything.

## Leftover worktrees/branches

- Eight older ones under `.claude/worktrees/`, not from this work. Not checked, so look
  inside and ask Toby before removing any.
