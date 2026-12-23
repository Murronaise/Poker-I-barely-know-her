# Speed, a second pass (3.4, 2.12.212)

Toby, 23 December 2026: "We need another pass looking at app performance". Every page was measured first, and only what was
slow was changed.

## What was slow

- **The logo.** Its shimmer was redrawn by code for ever, on every page. That alone kept a slow phone 17 to 26% busy while the
  app just sat open (48 to 65% while it snowed).
- **Pages arrived hidden.** The server sent the top bar, Games, Players, Rivals, the host's New game and Add player pages, and
  everyone's photos switched off, waiting for the app's code to fade them in.
- **The next game on Home** was fetched by the phone after everything else, so it came last.
- **Home jumped.** "Your game", what people owe and the host's button turned up late and pushed the page down.
- **Glass blur on cards** was worked out again for every frame of a scroll, over a plain background where it can't be seen.
- The server is quick (60 to 280 ms), and so are taps (56 to 184 ms to react).

## What changed

1. The logo's shimmer and glow are CSS, and settle after half a minute (`.wordmark` and `.chip-halo` in `globals.css`).
2. Nothing on the first screen is sent hidden. Checked with the app's code blocked, on 16 pages signed out and 10 as the host.
3. **The next game is in Home's own page** (`src/lib/shared-next-game.ts`). The server and the phone work it out with the same
   code (`workOutNextGame` in `src/lib/next-game.ts`), and the phone checks it again after loading. If the server can't read
   the database, the phone fills it in, as it used to.
4. **Home keeps room for what only this phone knows** (`src/components/home/KeepSpace.tsx`). The phone remembers how tall each
   piece was, never what was in it, and opens that much room before anything's drawn.
5. Cards inside a page have no blur (one rule at the end of `globals.css`). Bars, menus and pop-ups keep theirs.
6. The charts on Stats and on a night are only fetched when they're needed.
7. The second copy of Home's award cards, there for the loop, is added after the page has been drawn.
8. The "Season Wrap" banner no longer flashes up on a phone that has opened it (`hideIfWrapOpened`).

## Measured

On a pretend phone: 412x785, the processor slowed 4 times, 4G. 2.12.209 and 2.12.212 on the same computer, one after the
other or side by side, two or three goes each.

| | Before | After |
|---|---|---|
| Next game on Home, first visit | about 5 s | 1.8 s |
| Next game on Home, later visits | 2.8 s | 1.3 s |
| Games: words you can read | 2.5 s | 1.1 s |
| Players: words you can read | 2.4 s | 1.0 s |
| The name in the top bar | 2.1 to 2.5 s | 0.3 s |
| First sign of anything, any page | 0.95 s | 0.6 s |
| Changing leaderboard | 1.0 s | 0.1 s |
| Tapping a night on Games | 0.9 s | 0.7 s |
| Tapping Home | 1.5 s | 1.2 s |
| How far Home jumps, logged in (0.1 is a lot) | 0.059 | 0 |
| Home, just sitting there | 26% busy | 3% busy |
| Games, just sitting there | 19% busy | 2% busy |
| Home, while it snows | 54% busy | 28% busy |

No quicker: Home's other words (2 s), a night's page, and tapping a player, Polls or Me.

**On the live site**, the same pretend phone, 2.12.209 against 2.12.212, two goes each:

| | Before | After |
|---|---|---|
| First sign of anything, first visit (Home, Games, Players) | 1.6 to 2.3 s | 0.9 to 1.1 s |
| First sign of anything, later visits | 0.5 to 0.9 s | 0.3 s |
| Home's biggest piece there, later visits | 2.2 s | 0.5 s |
| The results picture for WhatsApp | 12 to 13 s | 2 to 4 s |

Home's own start-up work is about the same as it was (0.8 to 1 second of being too busy to answer a tap).

**Not measured:** a real phone, or an iPhone.

## Rules to keep it this way

- **Never send something on the first screen hidden.** Framer Motion's `initial={{ opacity: 0 }}` does exactly that. Use the
  CSS `rise-in` class, or `initial={false}` until `useIsMounted()` says the page has started (see `LeaderboardRace.tsx`).
- **Nothing should move for ever.** A loop needs an end, and should be CSS with only `opacity` or `transform`. The festive
  lights are the exception, and they cost next to nothing.
- **Something on Home that only the phone knows** goes inside a `KeepSpace`, or it'll push the page down when it arrives.
- **Anything that writes a vote, a night or a lock-in must drop the next-game cache:** `refreshNextGameSafely()` in the
  browser, `revalidateTag(NEXT_GAME_TAG, { expire: 0 })` in a route. A missed one puts itself right when the phone checks, but
  the old card shows first.
- `backdrop-blur` on a card in the page does nothing now, so leave it out of new ones.

## Known and left alone

- **Why Home's other words still take 2 seconds.** The whole page is there after 0.2, but React shows the grey loading screen
  for at least 0.3 seconds and then draws a long page in one go. Pages that are already built could do without a loading
  screen, but then a tap on a weak signal would look like nothing had happened. Drawing only what's on screen was tried, and
  made no difference. A shorter Home would help, so think about it with the new look.
- The first visit after logging in still jumps once: the phone hasn't seen how tall things are yet.
- With a game on, Home shows the next night for a moment before it says the game's running.
- Logged in, the button on the next-game card can change once, from "Pick your nights" to "See the votes".
- **Not worth doing:** a smaller Framer Motion, leaving Supabase out of the first load, the fonts, the server, or the festive
  lights and snow.
