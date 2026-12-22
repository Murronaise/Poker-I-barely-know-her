# Handoff — 22 December 2026, about 10:20 (Claude Desktop, Opus 5.6)

## Live state

- Live site: version 2.12.191, pushed to `main` early on 22 December (`f04bd02`).
- **Built, tested and merged into local `main`, but not pushed:** 2.12.192 to 2.12.196. They
  are Toby's "Work your way through all of them" list from 22 December, plus the missing
  Sunday he reported. No database structure changes.
- Last full check: 892 tests, types, lint (15 old warnings, no errors), the production build,
  and 58 screens measured at 412 and 320px wide, with animations on and off. A pretend game
  was also played to the end: count-up, End game, the save, the results, a player's view.

## What's waiting to go live

- **2.12.192** Players get the "Live game on" strip. The next game, with voting, is on every
  results page and the Me tab. "Are you sure?" boxes in the app's own style.
- **2.12.193** The new How It Works page, from the design he approved
  (`docs/handoff/how-it-works-design.html`). Code: `src/app/how-it-works/`.
- **2.12.194** One slim row per player on the host's phone, "Who wins?", Hand of the Night.
- **2.12.195** Nothing under 12px, and one name for each page.
- **2.12.196** Nights before a bank holiday now follow Scotland's list, not England's.

## Waiting on Toby

- **A yes to push, and a yes to add Sunday 3 January 2027 to the live calendar.** Once pushed,
  the 08:00 (UTC) job adds it by itself the next morning. Adding it by hand just makes it
  appear at once: one `poll_options` row in the "Yearly Calendar 2027" poll, `start_time`
  19:30, `label` "Sunday (bank holiday Monday)", `is_bank_holiday` true.
- The same job will add Thursday 25 March (Good Friday eve), Sunday 1 August and Monday
  29 November 2027. Sundays 28 March and 29 August are before English bank holidays only.
  They stay unless he asks for them to be removed.
- A practice game on two phones before Friday 25 December: the End Game list, a player
  opening the Hand Helper, hold-and-slide with a real finger, "Who wins?", the slim rows and
  the recap on his own phone. None of those have been tried on a real phone.
- Whether the "Tonight" host screen needs a real "not live yet" state, or should be a step
  in creating a game.

## Known gaps

- Voting before log-in was tried by logging in, not by signing up for a new account.
- Not tried on a real phone: the keyboard's Next button between players' boxes, and enlarged
  system text.

## Next steps

1. When he says yes: push `main`, check the deploy and the live site, then add the Sunday
   and check the Polls page shows it.
2. The morning after, check the 08:00 job on Admin: "Auto-confirm & reminders" should say OK.
3. An idea to pitch in chat, not build: when everyone's all in with cards to come, "Who
   wins?" could show each player's chance, like on TV.

## Watch out

- **Nights before bank holidays** come from `src/lib/calendar-nights.ts` and
  `src/lib/bank-holidays.ts`. `src/lib/calendar-top-up.ts` only ever adds nights, and never
  one less than three days away. A cancelled night keeps its row, so it isn't added back.
- **Hand of the Night** is a `"hand"` line in the game's own log, so it needed no new table.
  Save only appears once the winner can't change. "Who wins?" only uses cards people have
  turned over, and only saves if the host taps Save.
- The Hand Helper's cards are only ever held in memory, by `LiveGameBoard` for the host and
  `LiveSpectatorBoard` for players. Never save or send them.
- The live table, its More menu and the watch screen all link to
  `/how-it-works#omaha-rules`, so that address must keep working.
- The page's `<main>` is its own layer, under the site's top bar. A tall sheet inside it
  gets its title and Close button covered, so attach sheets to `<body>` with
  `createPortal`. All the live table's pop-ups do now.
- `askToConfirm()` in `src/components/ConfirmDialog.tsx` replaces the browser's own pop-ups.
- The voting pop-up can't be seen with `next dev` (it starts everything twice). Use a
  production build.
- The top bar notes an open table once per visit (`shouldNoteTable`). Noting it again undoes
  the finished-game page's clean-up and brings "Live game on" back after the game has ended.
- Toby always recounts a player's chips; their number only counts once the two match.
- Don't call `clearLiveGameId()` to fix link problems: it wipes the phone's saved copy of
  the game.
- `AGENTS.md` shows as changed because `next dev` rewrites it, and `.claude/launch.json` is
  untracked. Leave both out of commits.
- `git worktree remove` can fail with "Filename too long". Remove the `node_modules` link
  first, and look at what's left before deleting anything.

## Leftover worktrees/branches

- `december-improvements` is merged into local `main`. `visual-round-2` is merged too.
- Eight older worktrees under `.claude/worktrees/`, not from this work. Not checked, so look
  inside and ask Toby before removing any.
