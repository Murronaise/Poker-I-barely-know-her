# Smooth moves between pages (to-do 5.14)

**Status, 23 December 2026: a demo is made and nothing is built.** Toby has the demo, a private page
called "Smooth page moves" in their Claude artifacts. It's a stand-alone copy of the app's look with
made-up players. Build nothing until Toby has picked a style.

## The three styles in the demo

1. **Slide over** (my pick). The new page slides over the old one, which shifts a quarter of the way
   and dims, with a thin neon line on the moving edge. 380ms, `cubic-bezier(.32,.72,0,1)`. Tabs get a
   shorter, quicker move with a fade (260ms), because people change tab far more often.
2. **Side by side.** Both pages move the full width together.
3. **Short glide.** A small nudge and a fade. The old page fades out before the new one fades in, or
   their words overlap halfway.

## Proposed rules, all in the demo unless it says otherwise

- Tabs slide the way the green pill moves. Opening something comes from the right. Back comes from
  the left and lands where you left the page.
- The top and bottom bars stay still. Pop-ups still rise from the bottom (not in the demo).
- A quick second tap jumps to the end of the first move.
- A slow page slides in grey, then its contents fade in.
- Animations turned off on the phone means no movement at all.
- Not in the demo: phones only, computers stay as they are. No slide into or out of the live table,
  log-in, sign-up, invites (`/in/...`), the recap story or the TV page.

## What was tried on the real pages

On a private production build at 412x785, with a script added in the browser and no app code changed:

- Next's own `<ViewTransition>` doesn't animate Back (its guide says so), and `BackLink` uses
  `router.back()`. So the test used the browser's `document.startViewTransition` directly, and it
  worked both ways: tabs, opening a player or a night, "Back to ...", and the phone's Back button. The
  list came back to the exact spot each time.
- **From the tap to the page moving:** 46 to 137ms on this computer. With the processor slowed to a
  quarter: 172 to 342ms, and 555ms for Home. The slide waits for the new page to be drawn, so the
  green pill should move at once, and Home needs a look before this goes live.
- Smoothness on a real phone is **not proved**. Headless Chrome can't show that.

How each direction was done:

```js
// Forward: catch the tap before Next does, and change page inside the transition.
document.startViewTransition(async () => { router.push(href); await newPageIsIn(); });

// Back: catch popstate in the capture phase, before Next does.
addEventListener("popstate", (ev) => {
  if (ev.replayed) return;
  if (ev.hasUAVisualTransition) return;       // the phone has already slid it (iPhone's edge swipe)
  ev.stopImmediatePropagation();
  document.startViewTransition(async () => {
    const again = new PopStateEvent("popstate", { state: ev.state });
    again.replayed = true;
    dispatchEvent(again);                     // now Next changes the page
    await newPageIsIn();
    scrollTo({ top: placeFor(location.pathname), behavior: "instant" });
  });
}, true);
```

It also needed `history.scrollRestoration = "manual"`, a `view-transition-name` on each bar with its
animation off, `::view-transition { pointer-events: none }`, and the pages' own rise-in entrances
turned off during a move. Otherwise an empty page slides in and things pop up afterwards.
`src/lib/nav-history.ts` already knows forward from back.

**Which phones:** `startViewTransition` needs Chrome 111 or Safari 18 (iOS 18). Older ones change page
as they do now.

## The bug this turned up (2.12.201)

On some phone heights, opening a player or Leaderboards from partway down a list opened the page
partway down too. The loading screen was only just taller than the phone, so the browser pulled the
scroll up to within the top bar's height, Next took that as "already at the top", and the real page
opened where the list had been. `SkeletonPage` is now at least as tall as the screen on phones. Keep
it that way, and give any new `loading.tsx` the same frame.
