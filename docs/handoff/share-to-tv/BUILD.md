# Share to TV: carry on building it

Written 23 December 2026, about 20:45. Toby approved the new look that evening ("Build it"). **No code is written yet**, so
start at step 1 of "What to make". Where this and `README.md` differ, this one wins.

## Where things are

- **Worktree** `../wt-share-to-tv`, branch `share-to-tv`, cut from `december-improvements`. Its `node_modules` is a link to
  the project's. It has **no `.env.local`, on purpose:** the real one points at the live database. Make a pretend one there
  (made-up values, a local pretend server) and never commit it.
- **The approved design** is in `../share-to-tv-design`, outside this public project because it has players' portraits in it.
  Look at pictures 1 to 8 and the film first. `NOTES.md` there has the TV's exact model.
  - `demo/tv.js` and `demo/screens.js` draw every TV screen, already in old-style script. `demo/phone.css` is the phone sheet.
  - `demo/i/` is the artwork. Tables, rooms, sign, chips, card backs, fonts, `weave.png` and `suits.svg` can come into the
    project. The `<Name>.jpg` portraits can't.
  - `making/movie.js` has the movements and timings, `making/phones.mjs` every word on the phone screens, and
    `making/check.cjs` reads a QR code from a picture (needs `jsqr` and `pngjs`).

## Rules

- "Build it" covers building. Adding the table to the live database, pushing, and any real alert each need Toby's own yes.
- Pretend data only. Test games (`meta.test`) never show on a TV. Hosts are checked on the server.
- Design work goes to Opus, with ComfyUI where it makes better graphics. Toby asked for both.
- Commit to `share-to-tv` only. Say plainly that no real TV has been tried, until one has.

## Decided

- The TV deals **five spades of five different ranks** (154,440 hands). In code they're `23456789TJQKA`, with T drawn as 10.
- The host taps the same five on a 13-key pad and it connects on the fifth tap. Or scans the big card, which opens
  `/tv/<code>`, behind login: "Is this your TV?". Wrong cards: "No TV's holding those five".
- A code lasts 10 minutes, then the TV deals again by itself. Codes are limited per address, wrong tries per host.
- The TV makes a long secret and keeps it in localStorage, so it's still connected after being switched off. It's sent in a
  header, never in an address, and only its hash is stored. The code alone shows nothing.
- Ask every 2 seconds in a game and every 5 when idle, so a new game shows within a few seconds. After a long quiet spell drop
  to once a minute, except on a game night, so a TV left on all month stays free. Write "last seen" once a minute at most.
- The night's own `start_time` through `formatStartTime` ("7:30pm"), left off if there isn't one. The "8pm" in the pictures is
  made up.
- Players' own photos. Without one: the design's plain card with their initial (the app has no colour per player).
- Everything shifts by a few pixels now and then, against screen burn. The TV is named from its browser ("TCL TV").

## What to make

1. `supabase/migrations/20261223_tv_screens.sql`, marked NOT APPLIED. Copy the style of `20261222_player_invites.sql` (row
   security on, no policies, server only, how to undo it). Columns: id, code, when it runs out, secret hash, address hash,
   label, confirmed by and at, last seen, forgotten, created. One code can't be waiting on two TVs.
2. `src/lib/tv-screens.ts` with tests: dealing, hashing, running out, limits, connecting with one conditional update so two
   taps can't both win (as in `src/lib/invites.ts`). Wrong tries can go in `push_sends`, the way
   `src/lib/client-error-limit.ts` does it, so there's no second table.
3. `src/app/api/tv/screen/route.ts`, for the TV: POST deals a code, GET (secret in a header) says what to show.
   `src/app/api/tv/screens/route.ts`, for hosts: list, connect, forget. Copy the host check from `src/app/api/tv/link/route.ts`.
   Fixed names win over the `[id]` route beside them.
4. `src/lib/tv-show.ts` with tests: turns the live game, the next night or the last winner into ready-made words and numbers.
5. `src/app/tv/route.ts`, the page, with its script and artwork in `public/tv-art` (not `public/tv`, which clashes with `/tv`).
   Send the app's version in every answer and have the page reload when it changes, or a TV left open never gets updates.
6. `src/components/host-tools/TvCast.tsx`: the new sheet. Keep both exports (`LiveGameBoard.tsx` uses them, and `MoreMenu.tsx`
   opens it). Match `_live/TableLookSheet.tsx`, and keep the handler that stops Space, R and B reaching the table.
7. `src/app/tv/[code]/page.tsx`, the page behind the QR code. It can sit beside `route.ts` because it's a folder down.
8. `src/proxy.ts`: leave out exactly `/tv`, `/api/tv/screen` and `/tv-art/`. `/tv/<code>` stays in. `next.config.ts`: the same
   cache rule for `/tv-art` as `/pictures`.
9. The changelog (2.12.213 is the next free version; check again), marked `adminOnly`. Then this folder's `README.md`.

Keep `src/app/games/[id]/tv`, `api/tv/[id]`, `api/tv/link` and `TvBoard.tsx` for one release.

## Already found out

- **`src/lib/live-game-store.ts` and `live-spectator.ts` are "use client".** Calling them from the server once took down
  /admin. Take their types only, and write small server versions: still in is `cashOut === null`, bust is 0, cashed out is more
  than 0; the pot is the sum of `buyIn`; a running clock has `timer.endsAt`, a paused one `timeLeft`.
- `endsAt` comes from the host phone's own clock, so "seconds left" is only as right as that phone. Same as today.
- Safe on the server: `fetchActiveLiveGame` (skips test and saved games), `blind-schedule.ts`, `table-looks.ts`,
  `next-game.ts` with `getNextGameData()`, `getSharedData()` (throws if it fails), `format.ts`, `money.ts`. Blinds are in
  pounds (0.3 is 30p), so "30p" and "£1" need a small helper.
- End Game saves to `games`, then deletes the live row. So the winner comes from the newest saved game. Use the app's own sums
  for profit, not new ones.
- Photos are 1 to 2 MB originals. Ask for `/_next/image?url=…&w=640&q=75`.
- **The film draws the whole screen again for every frame.** That's far too slow for a TV. Build each layer once, change only
  what's new, and move things with CSS `transform` and `opacity` (with `-webkit-` too). The light strip needs a redraw every few
  seconds, not every frame.
- The TV spots big moments by comparing one answer with the last: someone out, blinds up, a winner. Don't replay them on load.
- **The TV is a TCL with Google TV.** Its browser is TCL's own app, BrowseHere, not tried yet. Android TV's screensaver starts
  after 10 minutes without a button press, so the page needs a wake lock and a silent looping video. If the browser's no good, a
  laptop and an HDMI cable shows the same screens.

## Not drawn yet, so keep to the same style

A paused clock, a scheduled break, someone cashing out with money, more than ten players, how long the winner stays up, no night
locked in yet, no signal, and a TV that's been forgotten.

## Done when

- Tests cover: a code runs out after 10 minutes, limited tries, hosts only, nothing shown before connecting, the page's script
  is ES5 (acorn, already installed) and none of the README's banned CSS is in it.
- The migration runs, and undoes, on a throwaway Postgres (PGlite in a scratch folder outside the project).
- The page works in a pretend old browser at 1920x1080 and 1280x720, photos included. A pretend game started on one phone shows
  on the pretend TV within a few seconds.
- `npx vitest run`, `npx eslint src`, `npx next build --webpack`, then `npx tsc --noEmit -p .` all pass (the build first, or tsc
  complains about `RouteContext`).
- Then ask Toby for the database change and the push, as two separate questions.
