# Handoff — 22 December 2026, just after midnight (Claude Desktop, Opus 5.6)

## Live state

- Live site: version 2.12.187 (`main` at `937ad21`), pushed and deployed.
- Finished and tested but NOT pushed: 2.12.188 (visual tidy-ups) and 2.12.189 (visual
  round 2). They're on branch `visual-round-2`, which is checked out in this folder.
  The last full check on `a5174b5` passed: build, 755 tests, lint and types. Only files
  in `docs/handoff` have changed since.

## In progress

- Toby asked for a review of the UI and the Hand Helper. It's done and was given to him in
  chat with mock-ups. He then said **"Build all three"**: voting when signed out, the Hand
  Helper, and an End Game count-up.
- He then said "Carry on, use the limit" (it resets at 02:20 on 22 December), so the main
  session built two of them itself, straight onto `visual-round-2`:
  - **Voting when signed out: built** (`245bdbf`). Types, lint and tests pass.
  - **End Game count-up: built** (`884332b`). Types, lint and tests pass.
  - Neither had been tried in a browser when this was written. If the commits after them
    don't say they were, do that first.
  - **Hand Helper: not started**, unless a later commit says otherwise.
- The plan for all three is in `docs/handoff/build-next.md`. The approved design
  is `docs/handoff/ui-review-mockups.html`; only its first, second and fourth sections
  (Hand Helper, ending a game, voting) are approved.
- The review's other suggestions are in that chat only. He hasn't approved them, so don't
  build them or add them to the roadmap docs.

## Waiting on Toby

- "Push it" for 2.12.188 and 2.12.189. He was asked again on 22 December and hasn't
  answered; before that he said "Not yet".
- A practice game on two phones, and trying the recap on his own phone, before Friday
  25 December.
- Whether the "Tonight" host screen needs a real "not live yet" state, or should be a step
  in creating a game.

## Next steps

1. Check the plan usage. Try voting and the End Game list on a private copy at phone size,
   and fix anything found.
2. Build the Hand Helper from section 2 of `build-next.md`, then review and try it too.
3. Run `npm run check`, add changelog 2.12.190 (the End Game entry is `adminOnly`), show
   Toby screenshots, and ask to push all three versions together.

## Watch out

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
