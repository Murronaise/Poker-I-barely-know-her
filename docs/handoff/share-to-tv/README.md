# Share to TV (5.19)

A TV opens `/tv` in its own web browser and deals five spades. A host taps the same five on their phone, or scans the big
card, and from then on the TV follows every game: the clock, the blinds, the pot, who's in and who's out, then the winner, and
the next night in between. It stays connected until a host presses **Forget this TV**.

**The look changed on 2 January 2027, to match "Inside the vault"** (`src/components/TvBoard.tsx`, the TV link, is the other half: change the
two together). The first look, a table with cards behind the rail, was missed when the rest of the site changed. One scene does
everything: the four tubes hold numbers (time left, or when the next game starts), the plate under them holds words, and faces go
down the side in the order they're sitting. Pictures with players in them are in `share-to-tv-design`, beside this project and
outside it. **Never move them in.**

## The pieces

| What | Where |
|---|---|
| The page a TV opens | `src/app/tv/route.ts`, `src/lib/tv-page.ts` |
| How everything looks, on the TV and in the phone's little picture of it | `public/tv-art/draw.js` |
| Asking the server, the clock, staying awake, sleeping, reloading | `public/tv-art/tv.js` |
| What's changed since the last answer, and which big moments that means | `public/tv-art/changes.js` |
| The big moments, step by step | `public/tv-art/moments.js` |
| Its artwork and letters | the rest of `public/tv-art` |
| What the TV asks | `src/app/api/tv/screen/route.ts` |
| What a host's phone asks | `src/app/api/tv/screens/route.ts` |
| Dealing, connecting, limits, forgetting | `src/lib/tv-screens.ts`, table `tv_screens` |
| What to show, as ready-made words | `src/lib/tv-show.ts` |
| What the server and both ends agree on | `src/lib/tv-types.ts`, `src/lib/tv-code.ts` |
| The sheet at the live table | `src/components/host-tools/TvCast.tsx` and the files beside it |
| The page behind the QR code | `src/app/tv/[code]/` |

## Rules to keep

- **The TV page is old-style on purpose.** Many TVs have a browser from years ago, and it shows a blank page for anything too
  new. ES5 script only, and no `@layer`, CSS variables, grid, `gap`, `min()`, `clamp()`, `inset`, `aspect-ratio` or blur.
  `src/lib/tv-art.test.ts` checks. No React, no Tailwind, none of the site's layout.
- **Nothing is drawn again for every frame.** Layers are built once and moved with `transform` and `opacity`. TVs are slow.
- **The server does the thinking.** The TV gets words and numbers, and counts the clock down itself from "time left".
- **The five cards alone show nothing.** The TV makes a secret key, sends it only in a header, and only its hash is stored.
  Hosts are checked on the server. Test games never show.
- **Limits:** 30 deals an hour for each home, 200 TVs waiting at once, 10 wrong tries in ten minutes for each host. Cards
  last ten minutes. The 200 keeps a mistyped card from ever landing on a stranger's screen.
- **A game says when its End Game list is open** (`meta.counting`). Chips are saved as they're typed, so without it the TV
  would announce everyone leaving, one by one.
- **`/tv`, `/api/tv/screen` and `/tv-art/` skip `src/proxy.ts`**, because a TV never logs in. `/tv/<cards>` doesn't.
- A TV can sit on the page for weeks, so every answer carries the release (`src/lib/tv-version.ts`) and the page reloads
  itself when that changes.

- **A new cloth or card back needs TV artwork:** `table-<name>.webp` (the clock on that cloth) and `back-<name>.svg` in
  `public/tv-art`, and a colour in `LIGHT` in `draw.js`. `tv-art.test.ts` fails until they're there. The clock pictures and the
  tubes come from `../scenes/redo/tvcloth.py`, which needs only Python.
- **The tubes have soft edges,** or a good TV in a dark room shows a box round them. `tube5-held-0.webp` is a 5 on a
  paused clock, in the first of the four places. Keep these and the tables at twice the size they are shown: at 1920 x 1080 they
  looked soft on a real 4K TV.
- **Never call `live-game-store.ts` or `live-spectator.ts` from the server.** They're "use client", and doing it once took down
  /admin. `tv-show.ts` has small server versions.

## How it behaves

- **The cards** are five spades of five different ranks. In code a ten is `T`. After three hands with nobody there the TV turns
  them over, stops asking and lets itself sleep until someone presses OK.
- **How often it asks:** every 2 seconds in a game or while it's waiting for a host, every 5 between games, and once a minute
  after half an hour of nothing, unless there's a game tonight. With no answer it backs off to every 30 seconds, keeps what's
  on screen, and says "No signal" after 20.
- **Staying awake:** Google TV's screensaver comes on after a few minutes without a button. The page asks for a wake lock, and
  also plays a tiny silent video right at the back, because not every TV has the first. Toby, 23 December: after two hours with no game on it stops doing both, so the TV can sleep.
  Never on a game night. A new game, a button, or switching the TV back on starts them again. If the TV has gone to sleep by
  itself, the page can't wake it: someone has to press a button.
- **Someone's out** once two answers in a row say so. Cashing out waits 6 seconds, while the amount's typed. Nothing plays when
  the page has only just opened, or after half a minute without an answer: it just shows how things are.
- **The winner** stays up for two hours after the game's saved.
- **Screen burn:** the whole picture shifts a few pixels every few minutes.
- **"Seconds left" is only as right as the host's phone clock,** because that's what sets when a level ends.
- **It doesn't know about tournaments.** Whichever goes live second has to teach it.

## What's been checked

On a pretend copy with made-up answers, a pretend old TV browser and a pretend phone, on 23 December 2026: a whole night from the
five cards to the winner, the QR code read from a 1280x720 screen, logging in on the way, the End Game list (nobody's announced,
then the winner), losing the signal, reloading, forgetting a TV, a new version arriving, and the phone's sheet at 412 and 320
wide. **Not checked: any real TV, or a real phone.**

## Which TVs

- **Toby's** is a TCL with Google TV. It has no browser of its own; TCL's free app
  [BrowseHere](https://support.tcl.com/en_US/browsehere-on-tcl-google-tv) is the way in.
- Samsung and LG sets have a browser built in. Roku and PlayStation 5 have none. If a TV's is no good, a laptop and an HDMI
  cable shows the same page.
- A phone can't send this page to a TV by itself: Chrome on Android only sends special Cast apps, and iPhones don't offer it.
- An iPhone's home-screen app doesn't share its login with Safari, so scanning may ask a host to log in. Tapping the cards
  in the app avoids that.

The old page (`/games/<id>/tv`, `api/tv/[id]`, `api/tv/link`, `TvBoard.tsx`, `use-tv-feed.ts`, `tv-token.ts`) still works, for
links people already have. It can go in the release after this one.

## Where this comes from

[What Android can cast](https://raw.githubusercontent.com/chromium/chromium/main/components/media_router/browser/android/java/src/org/chromium/components/media_router/caf/CastMediaSource.java),
[Samsung's browser versions](https://developer.samsung.com/tv/develop/specifications/web-engine-specifications),
[LG's browser versions](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine),
[what Tailwind needs](https://tailwindcss.com/docs/compatibility).
