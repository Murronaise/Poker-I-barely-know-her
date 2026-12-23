# Smooth moves between pages (to-do 5.14)

**Status, 23 December 2026: on for everyone since 2.12.203.** Toby tried the demo and picked "Slide
over". Hosts got it first (2.12.202), Toby tried it on a real phone and called it smooth. It hasn't
been tried on an iPhone.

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

## Turning it off

If it goes wrong on somebody's phone, turning animations off in the phone's settings stops it for them.
To stop it for everyone, make `canMove` in `src/components/PageMoves.tsx` return `false`. Pages then
change as they did before 2.12.202.

## How it fits together

- `src/lib/page-moves.ts`: the rules (what slides, and which way) and the trail (each page you've been
  on, how far down it you were and how tall it was). Tested in `page-moves.test.ts`.
- `src/components/PageMoves.tsx`: wraps every page in `layout.tsx`. React's `<ViewTransition>` does the
  move, round one tiny element that changes with the page. It comes from Next's own copy of React, so
  no test may import this file.
- `src/app/globals.css`, "Pages slide over one another": all of the look.
- `src/lib/use-remembered.ts`: `useState` that starts from what it was when you last left the page.
  Home, a player's buttons, the alerts card and a night's emoji row use it, so the page is whole while
  it slides instead of filling in and jumping. **What people owe is hidden until it's been checked
  again**, and only its space is kept (`BalanceChip`, `AdminLedgerSummary`): an old figure could mislead.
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
  the page. Two things with the same name cancel the slide, and so does taking a named thing off the
  screen before the slide ends.
- **Pop-ups outside the page:** one that stays open needs a name (the feedback sheet). One that closes
  as the page changes mustn't have one, or its blur hangs over the slide. It should go at once with the
  old page: see `AnimatePresence key={page}` in `PollLoginPrompt`, and `menuKey` in `NavBar`.
- A named box with no height isn't drawn during a slide. That's why the messages' box has one.
- **Try pages as a player who owes money, as the host with debts open, signed out, and with a game on.**
  Home is different for each, and settled-up test data hid two jumps from the first round of checks.

## Checked, on a private copy with pretend players

At 412x785 unless it says otherwise: every tab both ways, opening and leaving 13 kinds of page, the
menu, the logo, "Back to ..." with and without history, Back and Forward, second taps 30 to 300ms after
the first, two quick Backs, refreshing, leaving for another site, filters, links to part of a page, and
logging out. Coming back found the same place to within a pixel or two on every page. Also 360 and 430
wide, sideways, and a computer. Done as the host, as players (one owing money, one owed some, one who
hadn't voted) and signed out, and with a game on. An older phone and an iPhone's swipe were imitated.

- **From the tap to the slide:** 35 to 150ms. With the processor at a quarter speed, 140 to 460ms, which
  is up to about 0.1s later than the page used to change.
- **Slow signal:** the screen is never frozen for more than about 30ms.

**Not checked:** a real iPhone, and its swipe from the edge. Toby has tried it on a real phone.

## The bug this turned up (2.12.201)

On some phone heights, opening a player or Leaderboards from partway down a list opened the page
partway down too. The loading screen was only just taller than the phone, so the browser pulled the
scroll up to within the top bar's height, Next took that as "already at the top", and the real page
opened where the list had been. `SkeletonPage` is now at least as tall as the screen on phones. Keep
it that way, and give any new `loading.tsx` the same frame.
