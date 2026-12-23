# Share to TV (5.19): why it fails, and what would work

Toby, 23 December 2026: "We need to think about how we can get share to tv working". Toby approved the
design that evening ("Build it"). **It isn't built yet.** The plan, and how far it's got, is in `BUILD.md` beside this file.

## Why it doesn't work today

- **The Cast button never could.** Chrome on Android only sends special Cast apps to a TV, not an ordinary web page, and
  iPhones never show the option. Removed in 2.12.211; the sheet now lists only what works.
- **The page is too new for most TVs.** It needs about Chrome 111. By the makers' own tables that's a blank page on
  Samsung sets from 2017 to 2022 and LG sets from 2016 to 2022, no styling on 2023 sets, and fine from 2024.
- **The link is 113 letters long**, with capitals, typed with a remote.
- Roku and PlayStation 5 have no web browser. Google TV has none of its own either, but TCL makes a free one for its sets,
  [BrowseHere](https://support.tcl.com/en_US/browsehere-on-tcl-google-tv).

This comes from the makers' tables and a pretend old browser. No real TV has been tried.

## What would work: turn it round

1. Open a short address, `/tv`, in the TV's browser. Once, then bookmark it.
2. The TV shows a big QR code and a five-character code.
3. The host scans it, or types the code into the app, and taps **Connect this TV**.
4. That's it for good. The TV follows whatever game is live, and shows the next night in between.

It costs nothing. If a TV has no browser, an old laptop and an HDMI cable does the same job. A real Cast app costs $5 once
and only helps Android phones with Cast TVs, so it's worth a look only if that's what the house has.

**Toby's TV** is a TCL with Google TV, so BrowseHere is the way in. iPhone or Android makes no difference.

## How to build it

- **The page:** a route handler, `src/app/tv/route.ts`, that sends one plain HTML page, not a `page.tsx` (that brings in
  React, Tailwind and the site's layout). Old-style script only (ES5, tested with acorn in vitest). No `@layer`, CSS variables,
  grid, `gap`, `min()`, `clamp()`, `inset`, `aspect-ratio` or blur. A fixed 1920x1080 stage, scaled once, with a 5% safe edge.
- **The server does the thinking:** it sends ready-made words and numbers every 2 seconds in a game and every minute
  otherwise. The TV works the clock out from "seconds left", so a slow one stays right.
- **Pairing:** a `tv_screens` table (code, when it runs out, a hash of the TV's secret, who confirmed it, last seen,
  forgotten). Row security on and no policies, so only the server reads it. Codes last 10 minutes and are limited per
  address. The secret goes in a header, never in the address. The code alone shows nothing. Hosts only, checked on the server.
- **Forget this TV** in the sheet, and "only connect a code you can see on your own TV".
- An iPhone's home-screen app doesn't share its login with Safari, so scanning may ask the host to log in. Typing the code in
  the app avoids that, so offer both.
- Leave `/tv` and its data out of `src/proxy.ts`: they need no login.
- Keep today's long link working for one release.

**Try on the real TV:** whether its screensaver comes on (old sets have nothing to stop it), and whether its browser remembers
the pairing after being switched off.

## Where this comes from

[Chromium's list of what Android can cast](https://raw.githubusercontent.com/chromium/chromium/main/components/media_router/browser/android/java/src/org/chromium/components/media_router/caf/CastMediaSource.java),
[Samsung's browser versions](https://developer.samsung.com/tv/develop/specifications/web-engine-specifications),
[LG's browser versions](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine),
[what Tailwind needs](https://tailwindcss.com/docs/compatibility),
[Cast for web pages](https://developers.google.com/cast/docs/web_sender),
[registering a Cast app](https://developers.google.com/cast/docs/registration),
[Sony on browsers](https://www.sony.ca/en/electronics/support/televisions-projectors-lcd-tvs-android-/kd-85x91j/articles/00014209),
[new Fire TV sticks](https://www.aftvnews.com/amazon-confirms-all-future-fire-tv-sticks-will-run-vega-os-no-more-android-or-sideloading-on-new-models/).
