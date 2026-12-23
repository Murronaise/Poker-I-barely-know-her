# Smooth moves between pages (to-do 5.14)

**Status, 23 December 2026: built in 2.12.202, for hosts only.** Toby tried the demo and picked
"Slide over". Hosts get it first so Toby can try it on a real phone, because a jerky slide is worse than
none. Nobody has tried it on a real phone yet.

The demo is a private page called "Smooth page moves" in Toby's Claude artifacts.

## What it does

- **Opening a page:** it slides in from the right over the old one, which shifts a quarter of the way
  and dims. There's a thin neon line on the moving edge. 380ms.
- **Back** is the reverse, and puts you where you were on the page. That goes for "Back to ..." links
  and for the phone's own Back.
- **The tabs** (and the logo) shift a little and fade, the way the green pill moves. 260ms.
- The top bar, bottom bar, lights, snow, messages and the install card stay still. The open menu leaves
  with the page it was opened on.
- A tap during a slide jumps to the end of it, so the tap lands.
- **These never slide:** the live table, watching it, the TV page, log-in and sign-up, invites, `/rsvp`,
  the recap and the offline page. Nor does anything on a computer or tablet, with animations turned
  off, or on an older phone (it needs Chrome 125 or iOS 18.2). Those change page as they always have.

## Giving it to everyone

In `src/components/PageMoves.tsx`, change `const isHost = useIsAdmin();` to `true` and tidy away the
names. Then add a changelog entry that isn't `adminOnly`. Nothing else knows it's hosts only.

## How it fits together

- `src/lib/page-moves.ts`: the rules (what slides, and which way) and the trail (each page you've been
  on, how far down it you were and how tall it was). Tested in `page-moves.test.ts`.
- `src/components/PageMoves.tsx`: wraps every page in `layout.tsx`. React's `<ViewTransition>` does the
  move, round one tiny element that changes with the page. It comes from Next's own copy of React, so
  no test may import this file.
- `src/app/globals.css`, "Pages slide over one another": all of the look.
- `src/lib/use-remembered.ts`: `useState` that starts from what it was when you last left the page.
  Home, a player's buttons and the alerts card use it, so the page is whole while it slides instead of
  filling in and jumping. **Not for what people owe:** an old figure there could mislead.
- `src/lib/use-is-admin.ts` remembers its answer too, for the same reason.

## Traps

- **Back.** React won't move pages while the browser's `popstate` event is being handled, so
  `PageMoves` holds the event back and sends it on again a moment later. It has to be listening before
  the router is, so it's added in an effect that runs once, whoever is signed in.
- **An iPhone's swipe from the edge**, and newer Chrome, slide the page themselves. `hasUAVisualTransition`
  says so, and we leave those alone.
- **React also counts changes beside the element it's watching**, such as grey boxes being replaced, and
  would slide the page a second time. So it's switched off the moment the page is in.
- `<html>` needs its `view-transition-name` set in the page's own style, or React leaves the page itself
  out of the picture.
- **Anything that arrives with a sliding page is already in place.** Framer Motion's entrances are told
  so through its `PresenceContext`, CSS ones are finished early, and `CountUpNumber` doesn't count. What
  a page adds later still makes its entrance. A `whileInView` animation needs an `animate` too, or it's
  lost (see `HandOfTheNight`).
- **A new part of a page that loads late near the top** makes Back jump. Give it `useRemembered`, or a
  grey box of the same height.
- A new bar or card fixed to the screen needs a `data-still` name in `globals.css`, or it slides with
  the page. Two things with the same name cancel the slide.

## Checked, on a private copy with pretend players

At 412x785 unless it says otherwise: every tab both ways, opening and leaving 13 kinds of page, the
menu, the logo, "Back to ..." with and without history, Back and Forward, second taps 30 to 300ms after
the first, two quick Backs, refreshing, filters, links to part of a page, and logging out. Coming back
found the same place to within a pixel or two on every page. Also 360 and 430 wide, sideways, and a computer.
Ordinary players and people signed out see no slides.

- **From the tap to the slide:** 35 to 150ms. With the processor at a quarter speed, 140 to 460ms, which
  is up to about 0.1s later than the page used to change.
- **Slow signal:** the screen is never frozen for more than about 30ms.

**Not checked:** any real phone, how smooth it looks on one, an iPhone at all, and an iPhone's swipe from
the edge.

## The bug this turned up (2.12.201)

On some phone heights, opening a player or Leaderboards from partway down a list opened the page
partway down too. The loading screen was only just taller than the phone, so the browser pulled the
scroll up to within the top bar's height, Next took that as "already at the top", and the real page
opened where the list had been. `SkeletonPage` is now at least as tall as the screen on phones. Keep
it that way, and give any new `loading.tsx` the same frame.
