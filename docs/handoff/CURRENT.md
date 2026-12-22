# Handoff — 22 December 2026, about 02:55 (Claude Desktop, Opus 5.6)

## Live state

- Live site: version 2.12.191, pushed to `main` early on 22 December. Four releases went out
  together: 2.12.188 (visual tidy-ups), 2.12.189 (visual round 2), 2.12.190 (voting before
  log-in, the End Game list) and 2.12.191 (the Hand Helper). No database changes.
- Last full check: 822 tests, types, lint (16 old warnings, no errors) and the build.

## In progress

- Nothing is half-built. All three pieces of **"Build all three"** are live.
- **Asked for on 22 December:** "Improve the how it works page, expand on it and improve the
  animations". A working design is made: `docs/handoff/how-it-works-design.html` (made-up
  names; open it in a browser and tap the pictures). He has a private link to the same page.
  Nothing is built in the app yet. Wait for his yes.
- He also asked for other improvements to think about. They were pitched in chat. Don't
  build them, or add them to the roadmap docs, until he picks some.

## Waiting on Toby

- Whether the How It Works design is right, and which improvement comes next.
- A practice game on two phones before Friday 25 December. As well as the recap on his own
  phone, it should now cover the End Game list, a player opening the Hand Helper, and
  hold-and-slide with a real finger. None of those have been tried on a real phone.
- Whether the "Tonight" host screen needs a real "not live yet" state, or should be a step
  in creating a game.

## Known gaps

- Voting before log-in was tried by logging in, not by signing up for a new account.
- A signed-in player who opens the host's own link (`/games/<id>`, say one copied from
  Toby's screen) is sent to the watch screen as they should be, but `NavBar.tsx` has already
  marked their phone as the host's, so Home tells them "Your game's running". Older than
  this work. Don't fix it by calling `clearLiveGameId()` in `SpectatorRedirect`: that also
  wipes the phone's saved copy of the game, and would do it to Toby if the admin check
  failed on a bad signal.

## Next steps

1. Once he says yes, build the How It Works design. Things to keep:
   - The live table, its More menu and the watch screen all link to
     `/how-it-works#omaha-rules`, so that address must still work.
   - Each picture plays once when reached, then waits to be tapped. None of them loop.
   - The Omaha questions were checked with `src/lib/poker-hand.ts`. In the app, work the
     answers out with that code instead of typing them in.
   - Today's page is out of date in two places: it says you must be signed in to vote, and it
     never mentions the Hand Helper.
2. Build whichever improvements he picks. Start new branches from `main`.

## Watch out

- The Hand Helper's cards are only ever held in memory, by `LiveGameBoard` for the host and
  `LiveSpectatorBoard` for players. Never save or send them.
- The page's `<main>` is its own layer, under the site's top bar. A tall sheet inside it
  gets its title and Close button covered, so attach sheets to `<body>` with
  `createPortal`, as `CountUpSheet` and `HandHelperSheet` do.
- The mock-up's "Use their £41.00" button breaks Toby's 14 December rule that he always
  recounts a player's chips. It was built as "Check it", which opens his own recount.
- `AGENTS.md` shows as changed because `next dev` rewrites it, and `.claude/launch.json` is
  untracked. Leave both out of commits.
- Port 3200 (`poker-tracker-prod`) runs a production build, so rebuild and restart it to
  see changes.
- `git worktree remove` can fail with "Filename too long". Remove the `node_modules` link
  first, and look at what's left before deleting anything.

## Leftover worktrees/branches

- `visual-round-2` is merged into `main`.
- Eight older worktrees under `.claude/worktrees/`, not from this work. Not checked, so look
  inside and ask Toby before removing any.
