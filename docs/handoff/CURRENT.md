# Handoff — 22 December 2026, about 11:55 (Claude Desktop, Opus 5.6)

## Live state

- Live site: version 2.12.197, the festive look, pushed to `main` on 22 December at 11:37
  (`98988c4`) after his "Push it". Checked live: the main pages and the artwork all answer.
- 2.12.192 to 2.12.196 are his "Work your way through all of them" list from 22 December, plus
  the missing Sunday he reported. No database structure changes.
- Last full check: 916 tests, types, lint (15 old warnings, no errors), the production build,
  and 58 screens measured at 412 and 320px wide, with animations on and off. A pretend game
  was also played to the end: count-up, End game, the save, the results, a player's view.

## What went live

- **2.12.192** Players get the "Live game on" strip. The next game, with voting, is on every
  results page and the Me tab. "Are you sure?" boxes in the app's own style.
- **2.12.193** The new How It Works page, from the design he approved
  (`docs/handoff/how-it-works-design.html`). Code: `src/app/how-it-works/`.
- **2.12.194** One slim row per player on the host's phone, "Who wins?", Hand of the Night.
- **2.12.195** Nothing under 12px, and one name for each page.
- **2.12.196** Nights before a bank holiday now follow Scotland's list, not England's.
- **2.12.197** The festive look, from the design he approved. On from 1 December to 1 January
  by itself. It was checked on the private copy with a pretend 30 November and 2 January,
  animations off, and a game from the deal to the winner. Not tried on a real phone.

## In progress: personal invites and the welcome (5.9 and 5.12)

He said **"Build it"** to the design on 22 December: `docs/handoff/invite/README.md`, with the
nine screens in `kit.js` and `kit.css`. Work stopped at 89% of the 5-hour limit (it resets at
13:00). It's on `december-improvements` as `WIP:` commits, so don't merge them into `main` or
push until it's finished.

**Done and tested (17 tests, types clean):**
- `supabase/migrations/20261222_player_invites.sql`, the new table. **NOT APPLIED. Ask Toby
  first**, once it all works on the private copy.
- `src/lib/invites.ts`: make a link, look at one without using it, use it once, seven days.
- `POST /api/admin/invites` makes a link and the WhatsApp message (admins only).
- `POST /api/invites/use` uses it up and signs the phone in. It refuses if somebody is
  already logged in, so the host can't swap accounts by trying a link.

**Left to do:**
1. `/admin/invites` as drawn, a tile for it on Admin, and a button on a player's page. Read the
   table with the service client, after the admin check. Opening WhatsApp after waiting for the
   server can be blocked as a pop-up on iPhones, so test that tap.
2. `/in/[code]`: the face-down card, the turn, "You're in", and kind pages for used, run out,
   replaced and unknown links and for a phone that's already logged in. Plus the preview picture.
   Don't let search engines list it, send no referrer, and keep the app's pop-ups off it. Never
   record the code: leave `in` out of the list in `api/track-visit`, and check what
   `api/client-error` saves.
3. The story. Pull the player (bars, taps, timers) out of `RecapStoryPlayer.tsx` so both
   stories share it. Show it when the account is new (`isNew`). Then the vote, with `saveRsvp`.
4. Never show the made-up email address: look for `user.email` on the account page, and use
   `hasNoRealEmail()`. Password change and delete account need checking for these players.
5. Keeping iPhones logged in: Safari drops cookies written by page scripts after about seven
   days, and the login is rewritten by the page each time it refreshes. The server should set it
   again (`src/proxy.ts`). Look up what an app on an iPhone's home screen keeps.
6. The private copy's stand-in login needs `admin/users`, `generate_link`, `verify` and the new
   table before any of this can be tried there.
7. Changelog 2.12.198, full checks, pictures for Toby. Then ask for the table, and the push.

## Waiting on Toby

- Nothing on the invites yet. Two questions are coming: adding the table, then the push.
- Sundays 28 March and 29 August 2027 are before English bank holidays only. He's been told
  they stay in the calendar unless he asks for them to be removed.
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

1. Finish the invites and welcome (above).
2. From 23 December, check the 08:00 (UTC) job on Admin: "Auto-confirm & reminders" should say
   OK, and the calendar should have gained Thursday 25 March, Sunday 1 August and Monday
   29 November 2027. (Sunday 3 January was added by hand, with his yes.)
3. Then the to-do list in `docs/site-review-2026-12.md`, section 5: say who's in for them
   (5.10), drop-out alert (5.13), smooth moves between pages (5.14), table looks (5.11). Each needs a design shown to him first.

## Watch out

- **Festive look:** `PlayerAvatar` clips its photo with an inner span so the hat can overhang.
  A photo inside a clipping frame needs `festiveHat="none"` and its own `SantaHat` outside
  (see the profile). `HatRoom` adds space under a label, `OffSeason` hides a crown.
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

- `december-improvements` holds the unfinished invites, ahead of local `main`.
  `visual-round-2` is merged.
- Eight older worktrees under `.claude/worktrees/`, not from this work. Not checked, so look
  inside and ask Toby before removing any.
