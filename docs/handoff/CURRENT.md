# Handoff — 22 December 2026, about 14:00 (Claude Desktop, Opus 5.6)

## Live state

- Live site: version 2.12.197, the festive look, pushed to `main` on 22 December at 11:37
  (`98988c4`) after Toby's "Push it". Checked live: the main pages and the artwork all answer.
- 2.12.192 to 2.12.196 are Toby's "Work your way through all of them" list from 22 December, plus
  the missing Sunday Toby reported. No database structure changes.
- Last full check: 916 tests, types, lint (15 old warnings, no errors), the production build,
  and 58 screens measured at 412 and 320px wide, with animations on and off. A pretend game
  was also played to the end: count-up, End game, the save, the results, a player's view.

## What went live

- **2.12.192** Players get the "Live game on" strip. The next game, with voting, is on every
  results page and the Me tab. "Are you sure?" boxes in the app's own style.
- **2.12.193** The new How It Works page, from the approved design
  (`docs/handoff/how-it-works-design.html`). Code: `src/app/how-it-works/`.
- **2.12.194** One slim row per player on the host's phone, "Who wins?", Hand of the Night.
- **2.12.195** Nothing under 12px, and one name for each page.
- **2.12.196** Nights before a bank holiday now follow Scotland's list, not England's.
- **2.12.197** The festive look, from the approved design. On from 1 December to 1 January
  by itself. It was checked on the private copy with a pretend 30 November and 2 January,
  animations off, and a game from the deal to the winner. Not tried on a real phone.

## Built, not live: personal invites and the welcome (5.9 and 5.12)

Toby said **"Build it"** to the design on 22 December (`docs/handoff/invite/README.md`). It's
finished as **2.12.198** and tested on the private copy only. Two things need Toby's yes, in
this order, because the code needs the table:

1. **Add the table** in `supabase/migrations/20261222_player_invites.sql` to the live database.
   **NOT APPLIED.** It adds one table and changes nothing else. Afterwards check that signed-out
   and logged-in visitors can't read it, and run the security advisors.
2. **Push** `main`. Then check `/in/AAAAAAAAAAAAAAAAAAAAAA` says it can't find that card, and that
   the main pages answer. Don't make a test player on the live site.

**How it fits together**
- `/admin/invites`, or the button on a player's page, makes a link and opens WhatsApp with the
  message written (`src/components/admin/InviteList.tsx`, `src/components/invite/SendInvite.tsx`).
- `/in/<code>` is the face-down card. Turning it over calls `POST /api/invites/use`, which uses
  the link up and logs the phone in. Then `WelcomeStory.tsx`, then `WelcomeVote.tsx`.
- Players who come in this way have a made-up email address, which is never shown.
- The log-in page takes a pasted link or the whole message (`PasteLink.tsx`). It's the only way
  back into an iPhone's home-screen app, because a tapped link always opens Safari.
- `src/lib/keep-login.ts` and `/api/keep-login` stop iPhones forgetting the login. Safari only
  keeps a login saved by the page for seven days, so the server saves it again. The home-screen
  app starts with a copy of Safari's login, and the two used to log each other out, so the app
  gets a login of its own.

**Checked:** 965 tests, types, lint (15 old warnings), the production build, every page at 412px,
the invite screens at 320 to 1280px, animations off, no signal, a server fault, two taps at once,
used, replaced, expired and made-up links, and hosts being refused.

**Not checked:** a real iPhone or Android phone, and Supabase's real log-in service (the private
copy has a stand-in; their source code agrees with how it's used). The first real link is the
first true test, so it should go to someone who'll say if it goes wrong.

## Waiting on Toby

- **Adding the invites table, then the push** (above).
- One night in the live records is dated 31 December 2020, five years before the next (1 March
  2026). It might be 2025. The new story opens with it for everyone who played. Toby's been
  asked; don't change it without an answer.
- Six names on the live players list have never played (Another, Player A, Player F, Player G,
  Test, Tester). They sit behind a "more" button on Invites. Not deleted.
- Sundays 28 March and 29 August 2027 are before English bank holidays only. Toby's been
  told they stay in the calendar unless asked to remove them.
- A practice game on two phones before Friday 25 December: the End Game list, a player
  opening the Hand Helper, hold-and-slide with a real finger, "Who wins?", the slim rows and
  the recap on Toby's own phone. None of those have been tried on a real phone.
- Whether the "Tonight" host screen needs a real "not live yet" state, or should be a step
  in creating a game.

## Known gaps

- Voting before log-in was tried by logging in, not by signing up for a new account.
- Not tried on a real phone: the keyboard's Next button between players' boxes, and enlarged
  system text.

## Next steps

1. The table and the push for the invites (above), once Toby says yes to each.
2. From 23 December, check the 08:00 (UTC) job on Admin: "Auto-confirm & reminders" should say
   OK, and the calendar should have gained Thursday 25 March, Sunday 1 August and Monday
   29 November 2027. (Sunday 3 January was added by hand, with Toby's yes.)
3. Then the to-do list in `docs/site-review-2026-12.md`, section 5: say who's in for them
   (5.10), drop-out alert (5.13), smooth moves between pages (5.14), table looks (5.11). Each needs a design shown first.

## Watch out

- **Server code reaches `src/lib/supabase/client.ts`** (through `aliases-db.ts`), so nothing that
  file imports may use a React hook. Only the production build notices. That's why
  `src/lib/standalone.ts` is separate from `install-platform.ts`.
- Trying invites on the private copy opens WhatsApp for real. Block it in the test browser.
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

- `december-improvements` and local `main` are the same: the finished invites, not pushed.
  `visual-round-2` is merged.
- Eight older worktrees under `.claude/worktrees/`, not from this work. Not checked, so look
  inside and ask Toby before removing any.
