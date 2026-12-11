# UI / UX / Accessibility review (area prefix UX)

Summary: the site looks polished and the live table already has good recovery tools (event log with tap-to-fix, undo toasts, save indicator). The biggest problems are on the phone: the host's player list sits below three other panels, and the money buttons players use to settle up are about 24px tall with 10px text.
Contrast and form labels are the main accessibility gaps (lots of 30-40% white text at 9-10px, and almost no `<label>` is wired to its input).
Counts: 2 high, 9 medium, 13 low, 3 nice-to-have. Quick wins are listed at the end.

Method: read every page and component in `src/app/**` and `src/components/**`, and fetched the public pages (`/`, `/leaderboards`, `/stats`, `/players`, `/games`, `/changelog`, `/install`, `/login`). The fetch tool only returns the server HTML summary, so it could not show post-load states. Where a fetch result looked odd (stray "press ? for shortcuts" backticks, "Poker Open", "Kai Kai") I checked the code and they are artefacts of text extraction, not real bugs. Those pieces are hidden on phones or are separate elements.

---

## High

### UX-1 Live table on a phone: the player list is buried under the timer, audit, event log and End Game
- Severity: high
- Size: M
- Confidence: confirmed (layout in code); pixel estimate is likely
- Where: `src/app/games/[id]/_live/LiveGameBoard.tsx` around lines 1470-1620 (the `<aside>` renders before the roster `<section>`, and the layout is only side-by-side from `xl`); `MobileActionBar.tsx`
- Problem: below 1280px everything stacks in this order: timer card (min 240px), Table Audit (~190px), Events (up to 280px), End Game button, and only then the player cards. That is roughly 800px of other things before the first player on a 390x844 phone. Rebuys and cash-outs are what the host does all night, and they have to scroll past the timer (which is duplicated in the sticky bottom bar anyway). Once scrolled into the roster, the Table Audit totals ("Chips on table") are off-screen, so the host can't see the buy-in vs cash-out balance while typing cash-outs. With 10-12 players the cards are about 200px each (about 2,400px of scrolling), and cashed-out players keep their full height. The timer card also shows a keyboard-shortcuts icon that is meaningless on a phone. "Advance level" is only reachable through a 16px gear in the top corner of that card, which is also scrolled away by then.
- Fix: on phones (`< md`) put the roster first and move the timer card, Audit and Events into collapsed sections below it, or into a "Table" sheet opened from the action bar. Put a one-line sticky summary in the action bar ("In £X, out £Y, diff £Z"). Collapse cashed-out players into a single compact row. Add "Level" (advance blinds) to the More sheet. Hide the keyboard icon on touch.

### UX-2 The settling-up buttons are tiny (about 24px tall, 9-10px text)
- Severity: high
- Size: S
- Confidence: confirmed
- Where: `PaymentClaimControl.tsx:98` (`px-2 py-1 text-[10px]`; the `md` size is still `py-1.5 text-xs`), `SettlementSettleButton.tsx` (`px-2 py-1 text-[10px]`), the pay-provider chips in `AccountBalance.tsx` (`px-2 py-1 text-[10px]`), `GameHistoryDetails.tsx` lines ~456-607 (9-10px labels, 10px provider chips)
- Problem: "I've paid", Revolut/Monzo/PayPal, Confirm, Reject and Mark Paid are the most important taps in the app, used when people are leaving, tired or drunk. They are roughly 24px high with 10px text, well under the 44px guideline. For Toby, Confirm and Reject sit side by side with a 6px gap, and Reject is red and adjacent, so a mis-tap rejects a real payment (this tells the player "claim rejected"). Confirm also has no undo toast.
- Fix: make these controls at least 44px tall with 12-14px text on phones (`min-h-11 px-4 text-xs`/`text-sm`). Stack Confirm/Reject with a visible gap or put Reject behind a confirm. Add an Undo action to the "payment confirmed" toast. Put the pay-app links on their own row of larger buttons.

---

## Medium

### UX-3 "Auto-Balance" quietly rewrites everyone's cash-out
- Severity: medium
- Size: S-M
- Confidence: confirmed
- Where: `LiveGameBoard.tsx` ~1020-1065 (`calculateResults`)
- Problem: when buy-ins and cash-outs don't match, an all-caps error toast ("CHIP MISMATCH ALERT!") offers an Auto-Balance action that scales every player's cash-out proportionally (e.g. a £3 shortfall makes every winner's payout slightly wrong). It is a 12-second toast at the top of the screen, far from the host's thumb, and it doesn't show who changed by how much. The result then goes straight to "please verify and re-finalize". A single typo (one £250 instead of £25) gets spread across everyone as pennies and the real error disappears.
- Fix: replace the toast with a small sheet: "Cash-outs are £X over / under. Who's wrong?", listing each player with their cash-out, plus "Fix this person" (focus the input) as the primary action. Keep a proportional rescale only as an advanced option with a before/after preview. Use sentence case instead of "CHIP MISMATCH ALERT!".

### UX-4 End Game saves to history on one tap, with no confirmation
- Severity: medium
- Size: S
- Confidence: confirmed
- Where: `LiveGameBoard.tsx` `calculateResults` and the End Game button (~1585); `ResultsScreen.tsx`
- Problem: a tap on End Game (once all cash-outs are filled and balanced) immediately writes the game to history and the leaderboards, clears the live-game pointer and discards the cloud copy. "Back to Table" exists and re-finalising overwrites cleanly (`saveFinalizedGame` upserts), so it is recoverable, but the host's "I'm not done" moment has already published the result and cleared the "Live game" banner for everyone.
- Fix: add a confirm step: "End the game and save results? 6 players, pot £120.00." Put the save behind that button.

### UX-5 Undo toasts: at the top of the screen, 5-7 seconds
- Severity: medium
- Size: S
- Confidence: confirmed
- Where: `LiveGameBoard.tsx` `rebuyPlayer` (5s), `bustPlayer` (7s); `layout.tsx` Toaster `position="top-center"`
- Problem: the host's thumb is at the bottom or mid-screen when tapping a player's Rebuy/Bust, but the Undo lands at the top, away from the thumb, and disappears in 5 seconds. For a tired or drunk host the realistic recovery is to notice a wrong tap a few seconds later, find the event log (far up the page on phones, see UX-1), tap the row and use the fix sheet. That works, but is slow.
- Fix: on the live route, show toasts at the bottom above the action bar, with 8-10s duration for money actions. Make the player card itself show "+£25 added, Undo" inline for a few seconds.

### UX-6 Almost no label is connected to its input; screen readers hear "edit text"
- Severity: medium
- Size: S-M
- Confidence: confirmed (36 `<label>` elements without `htmlFor`, in 13 files)
- Where: login, signup, forgot/reset password (each has `<label>` with no `htmlFor`/`id`), `account/page.tsx` (8), `games/create/page.tsx` (5), `games/poll/new/page.tsx` (5), `HistoryActions.tsx` (4), `AliasForm.tsx`, `players/new/page.tsx`; the live table's Buy-in / Food / Cash Out inputs (`LiveGameBoard.tsx` ~1197-1250 and the desktop table) use a `<span>` as a pseudo-label and have no `aria-label` at all; the players search box and games search box are placeholder-only
- Problem: for blind or low-vision players it's unclear which field is which. On phones, tapping the label text doesn't focus the field either. On the live table, each of 12 players has three unnamed money inputs.
- Fix: add `id`/`htmlFor` pairs (or wrap the input inside the label). Give live-table inputs `aria-label={`${name} buy-in`}` etc. Give search boxes `aria-label`.

### UX-7 Poll calendar voting: yes-only, hidden long-press, nothing explains the colours
- Severity: medium
- Size: M
- Confidence: confirmed
- Where: `src/app/games/poll/PollsCalendarClient.tsx` `DayCell` (~795-930), `MonthGrid`
- Problem:
  - Each day is a button whose accessible name is just the number ("15"). A screen reader can't tell the month, whether it's a possible game date, whether you voted, or how many are in. Selection is shown by colour only (no `aria-pressed`). The tooltip (`title`) is invisible on a phone.
  - "Who's in" is a long-press gesture with no hint text anywhere.
  - Tapping toggles "yes" and nothing else, so there is no way to say "maybe" or "no". The Me tab's Next Game card and the login poll prompt offer Yes/Maybe/No, so the two vote models differ.
  - Six months of 7-column grids stack into a long page, and a stray tap while scrolling casts or removes a vote silently (no toast on success).
  - Cell size is about 38px on a 360px-wide phone.
- Fix: give each cell `aria-label="Fri 15 Jan, game option, you voted yes, 4 in"` and `aria-pressed`. Add a one-line legend and "Press and hold a date to see who's in". Add a small tap-to-confirm toast ("Voted yes for Fri 15 Jan. Undo") or a Yes/Maybe/No sheet on tap. Consider showing only the next 2-3 months by default.

### UX-8 "What do I owe?" is not on the Home page, and is a scroll down on the Me tab
- Severity: medium
- Size: S
- Confidence: confirmed
- Where: `components/home/MyStatsStrip.tsx` (net / last result / form only); `account/page.tsx` order: Verified profile card, Next game card, then Balance + Form
- Problem: the goal "see what I owe and pay it" takes: tap Me, scroll past the profile card and the Next Game card, find Balance. Home shows a signed-in player's lifetime net but not what they currently owe, even though `AccountBalance` already computes it. The unpaid push reminder lands on the game page, which is fine, but a player opening the app on the way home from the game has no direct route.
- Fix: add a "You owe £X" (red) or "You're owed £X" chip to `MyStatsStrip` (or a banner above it) linking to `/account#balance`. On the Me tab put Balance above the Next Game card when the player owes money. Add an `id="balance"` anchor.

### UX-9 The host can start a second game while one is already running
- Severity: medium
- Size: S
- Confidence: confirmed (no live-game check in `games/page.tsx` or `games/create/page.tsx`)
- Where: `src/app/games/page.tsx` (always shows Start New Game for admins; the Home hero hides its copy of the button while live), `src/app/games/create/page.tsx`
- Problem: on the Games tab, the page title says "Manage active games or view past session histories", but there's no active game on it, and "Start New Game" stays prominent during a live game. A mis-tap leads to a fresh game replacing the live-game pointer (the old live game is only recoverable from the cloud copy). The red "Live game on" strip on the tab bar is there, but it isn't on the page itself.
- Fix: on `/games`, show a "Game in progress: Resume table" card at the top and relabel/disable Start New Game while live (or confirm: "A game is already running. Start another?"). Same guard on `/games/create`.

### UX-10 Many small labels are low-contrast text on a dark background
- Severity: medium
- Size: M
- Confidence: confirmed (calculated against #0E1117)
- Where: sitewide. Counts: `text-white/40` x220, `text-white/30` x106, `text-white/20` x19, `text-white/25` x7; `text-[10px]` x169, `text-[9px]` x31, `text-[11px]` x25. Examples: games list stat labels (9px, 40%), history page labels (9px, 30-40%), season race footer (10px, 30%), "Last result"/date lines, footer links (25%)
- Problem: 40% white is about 3.8:1 and 30% white about 2.7:1, against the 4.5:1 needed for small text. At 9-10px, on a phone in a dim room, they are hard to read for anyone, and several carry real information (Buy-in/Cash-out labels, dates, "awaiting confirmation"). Neon green and red-400 on the dark background are fine (13.9:1 and 6.8:1).
- Fix: raise informational small text to at least `text-white/60` (about 7:1) and keep 30-40% only for decorative things. Set a minimum text size of 11-12px (`text-xs`) for anything a person must read. A quick win is a find-and-replace of `text-white/30`/`/40` on `text-[9px]`/`text-[10px]` elements.

### UX-11 New-friend onboarding: lands on a generic Home, and "Verified" isn't verification
- Severity: medium
- Size: M
- Confidence: confirmed
- Where: `signup/page.tsx`, `login/page.tsx` (default `next` is Home), `WelcomeCard.tsx` (only shown on `/account`), `players/page.tsx` (BadgeCheck "Verified")
- Problem:
  - After signing up, confirming the email and logging in, a new friend lands on Home (stats for everyone) and the helpful Welcome card (RSVP, install app, leaderboards) is only on the Me tab, which they have no reason to open.
  - Signup tells people "Found N sessions for 'Kai' — your stats will link automatically" and the Players page shows a green "Verified" badge for any registered account. Nothing verifies identity: whoever registers the name first gets the history (and the pay buttons). The real Kai then sees "This player name is already taken" with no way forward (no "ask the host" message).
  - A typo ("Chris" for "Christopher") shows "No history found" and quietly creates a second, empty player.
- Fix: send a first-time login to `/account` (or show `WelcomeCard` on Home for players with 0 sessions). On "name already taken", add "If this is you, ask Toby to link your account". Rename the badge to "Has an account" (or add a host-approved link step). Offer name suggestions from the roster on signup ("Did you mean Christopher?").

---

## Low

### UX-12 /games and /players show a misleading empty state when loading fails
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `games/page.tsx` ~72-120 (`finally` sets `loaded` even on error; empty list renders "No sessions found / Try adjusting your search filters"), `players/page.tsx` ~144-170 (error is only logged; the list is "No players match “”")
- Problem: on a flaky connection friends see "No sessions found" and may think history was deleted. These two pages are still fetched in the browser (not server-rendered like Home and Leaderboards), so the loading skeleton shows first.
- Fix: track an `error` state and show "Couldn't load games. Tap to retry." Separate "no games yet" from "no search match". When the query is empty, don't print `“”`.

### UX-13 "Back to Dashboard" on login/signup probably sits behind the nav bar
- Severity: low
- Size: S
- Confidence: likely (absolute positioning with no `relative` ancestor; I did not render it)
- Where: `login/page.tsx:127`, `signup/page.tsx:ca. 209`, probably forgot/reset-password as well
- Problem: the link is `absolute top-6 left-4` but the page `<main>` is not `relative`, so it is placed against the page top, which is behind the sticky 69px nav (z-50). It is hidden or half covered on phones.
- Fix: make `main` `relative` (and drop the top offset) or put the link in normal flow above the heading.

### UX-14 Leaderboards category bar sticks at a hard-coded 60px and can slide under the nav
- Severity: low
- Size: S
- Confidence: likely
- Where: `leaderboards/page.tsx:157` (`sticky top-[60px]`) versus `NavBar.tsx:255` (nav is about 69px high, plus `safe-pt` in the installed iPhone app)
- Problem: the nav is taller than 60px (`py-3` + 44px hamburger), and in the installed iOS app it also includes the status-bar inset, so the sticky category chips tuck under the bar when scrolling.
- Fix: expose the nav height as a CSS variable and use `top-[var(--nav-h)]`, or make the nav non-sticky on that page.

### UX-15 Reduced-motion is only partly honoured
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `SuperlativesMarquee.tsx` (requestAnimationFrame auto-scroll; the file has no `prefers-reduced-motion` check, so the CSS rule that stops `.animate-marquee` does not apply to the touch scroller), `NavBar.tsx:271` and `:573` (Framer `backgroundPosition` and opacity loops continue because `MotionConfig reducedMotion="user"` only disables transform/layout animation), `animate-ping` live dots
- Problem: people who ask their phone for less motion still get a permanently creeping carousel and a shimmering logo. The carousel auto-moves for more than 5 seconds with no pause control (the touch handlers pause it only while touched).
- Fix: check `matchMedia("(prefers-reduced-motion: reduce)")` in the marquee and don't start the RAF loop. Gate the logo shimmer and chip glow on the same query. Add `motion-reduce:animate-none` to ping dots.

### UX-16 Modals don't manage focus or Escape, and one isn't marked as a dialog
- Severity: low
- Size: S-M
- Confidence: confirmed
- Where: `PollLoginPrompt.tsx:178` (no `role="dialog"`/`aria-modal`/`aria-labelledby`, no Escape), `_live/dialogs.tsx` `LiveGameDialog` (has the role, but no Escape, no focus move, no focus trap), `EventCorrectionSheet.tsx`, `HistoryActions.tsx` delete modal (~515), `PollsCalendarClient.tsx:564` push-confirm dialog (has `role`, no Escape/focus)
- Problem: for keyboard and screen-reader users, focus stays on the page behind. On desktop (the host's laptop) Escape doesn't close them. Backdrop-tap closes most of them, which is fine on touch.
- Fix: one shared `<Modal>` that moves focus in, traps it, closes on Escape and restores focus.

### UX-17 Destructive-action confirmations are inconsistent (native `confirm()` vs custom modal, some none)
- Severity: low
- Size: S-M
- Confidence: confirmed
- Where: native `confirm()`: `AliasRow.tsx:15`, `HistoryActions.tsx:239`, `poll/[id]/page.tsx:201,214`, `players/page.tsx:191`, `PollsCalendarClient.tsx:320`; custom modal: game delete in `HistoryActions.tsx:515`; none: delete blind template X in `games/create/page.tsx:672` (tiny target, `title` only), logout (no confirm, which is fine), poll "Send reminder" has a custom dialog
- Problem: native dialogs look different (and in some installed-PWA/in-app browsers are suppressed), so behaviour varies. "Lock in this date" sends a push to everyone, which is exactly the kind of action to confirm with a nicer sheet.
- Fix: one reusable `ConfirmSheet`; use it for these. Make the template delete a 44px target with an `aria-label`.

### UX-18 Naming and format inconsistencies
- Severity: low
- Size: S
- Confidence: confirmed
- Where and what:
  - Navigation: "Dashboard" (desktop) vs "Home" (phone bar) for the same page; "What's New" (menu) vs "Changelog" (page title); "Stats" (nav) vs "Volume Breakdown" (H1); "Leaderboards" (nav) vs "The Rich List" (H1 and first tab); "Games" vs "Game Sessions" vs "Sessions"; "Me" vs `/account` "Account Settings".
  - Dates: long en-GB on cards ("Friday 11 Dec"), "5 Dec 2026" in lists, "December 11, 2026" (US order) in the changelog and in Account's "Member Since" (`account/page.tsx:737` uses `en-US`).
  - Money: formatting is consistent (`formatMoney`), except the create-game blind presets read "£1 / £2" while the live table shows "£1.00 / £2.00", and the rebuy buttons read "+10"/"+25"/"+50" with no £ (the title says £).
  - Wording: the event log says "rebuyed", the toast says "rebought". "7p", "sess", "win" abbreviations (Stats `{n}p`, Recent Sessions `{n}p`, leaderboard podium "7 sess"). "Join live game / Join" is shown to the host on Home (it's their own table; "Resume" is clearer; the NavBar already says "Resume live game").
  - Changelog tallies use developer words ("1 breaking").
- Fix: pick one name per page and use it in nav, tab bar and H1. Use `formatGameDate`/en-GB for all dates. Say "rebought" everywhere. Spell out "players"/"sessions" in the first occurrence or add a title.

### UX-19 Leaked setup/jargon in user-facing errors
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `src/app/error.tsx:30-34` (prints `error.message` raw to every player), `account/page.tsx:347` ("run the Phase A migration in Supabase"), `AdminGameNotes.tsx:58`, `AliasForm.tsx:34`, `players/new/page.tsx:103` ("Supabase unavailable")
- Problem: players can see raw database error text on the "Hand Misdealt" page, and the Account page tells a friend to run a migration.
- Fix: show a friendly message and a "Copy details" button for Toby, and keep technical messages for admins only.

### UX-20 Create-game player picker isn't keyboard/screen-reader operable and is hard to scan on a phone
- Severity: low
- Size: S-M
- Confidence: confirmed
- Where: `games/create/page.tsx` ~515-560 (`<div onClick>` cards, no role/`aria-pressed`/key handler; single horizontal strip of 112px cards)
- Problem: the pickers can't be reached by keyboard or announced as selected. On a phone, 12 players in one sideways strip means swiping to find someone, with no search. The selection count "6 / 12" is good, but the selected state is mostly colour.
- Fix: render as `<button aria-pressed>`; consider a wrapping 3-column grid on phones (the host picks once a night) or a "Same as last game" shortcut (it exists: "Loaded last game's setup").

### UX-21 Live-table status hints are tooltips only
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `LiveGameSaveIndicator.tsx` (explanations in `title`), gear/reset/keyboard buttons in `LiveGameBoard.tsx` (`title` only; targets about 23px), rebuy presets
- Problem: on a phone, a dim "Offline" or "On device" word has no explanation (tooltips don't show on touch), and the host can't tell whether the game is safe. The gear and reset icons are about 23px, and Reset zeroes the level clock with no confirm or undo.
- Fix: tapping the status pill opens a one-line explanation ("Offline — saved on this phone, will sync when you're back"). Make the gear/reset 44px, and give Reset an Undo toast.

### UX-22 Charts and tab switchers have no text alternative or roles
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `LifetimeProfitChart.tsx`, `StatsClient.tsx` bar chart, `GameHistoryDetails.tsx:171-195` (Standings / Payments segmented control has no `role="tablist"`/`aria-selected`), home page has no `<h1>`
- Problem: screen-reader users get nothing from the charts, don't hear which tab is selected, and the Home page has no top-level heading.
- Fix: `role="img"` with a short summary label (or an off-screen table), `role="tablist"`/`tab`/`aria-selected` on the switcher, and a visually-hidden `<h1>` on Home.

### UX-23 Rebuy presets are fixed at £10 / £25 / £50 whatever the buy-in
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `_live/types.ts:30` (`REBUY_PRESETS`)
- Problem: the game's buy-in presets on the create page are £20/25/50/100, and blinds can be £0.10/£0.20. A £10 game or a £5 rebuy means typing into the buy-in box (which works and logs the difference, but is slower and not obvious).
- Fix: build presets from the game's buy-in (1x and 0.5x), keep a "Custom" button that opens a number pad.

### UX-24 Empty-state dead ends
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `PollsCalendarClient.tsx:625` ("No Calendar Data - no initialized polls", no guidance for non-admins), `leaderboards` empty-season message is fine, `games/page.tsx` search empty is fine
- Problem: a friend sees "No Calendar Data" with nothing to do.
- Fix: "No dates yet. Toby will open the calendar soon" plus a link to Home.

---

## Nice-to-have

### UX-25 Password fields have no show/hide toggle
- Severity: nice-to-have, Size: S, Confidence: confirmed
- Where: login, signup, account change-password, reset-password
- Problem: phone typing with an 8-character mixed password after a few drinks. Also `Player Name` on signup has `autoComplete="username"`, which can make the phone offer an email address for the name field.
- Fix: eye toggle on password fields; set the name field to `autoComplete="nickname"`.

### UX-26 Install and notification onboarding is two taps deeper than it needs to be
- Severity: nice-to-have, Size: S, Confidence: confirmed
- Where: `NotificationSettings` sits at the bottom of the Me tab under two collapsed sections
- Problem: push reminders (game confirmed, owe-money nudges) are the main reason to install, but turning them on means Me, scroll, Notifications.
- Fix: a one-time "Get game reminders?" card on Me/Home after install (standalone mode), with a single Enable button.

### UX-27 Season race and Stats jargon
- Severity: nice-to-have, Size: S, Confidence: confirmed
- Where: `SeasonRace.tsx` ("clear of 2nd · min 3 nights to lead"), `StatsClient.tsx` ("Volume = sum of pot sizes", "Avg Pot")
- Problem: terms like "Volume" and "min nights to lead" are explained only in small print.
- Fix: plain words ("Total money in") and a one-line "How this works" under the heading.

---

## Quick wins (each under an hour)
1. UX-2: raise payment buttons to `min-h-11`, 12-14px text, wider gap between Confirm and Reject.
2. UX-10 (partial): bump `text-[9px]`/`text-[10px]` + `text-white/30|40` to `text-xs` + `text-white/60` on the Payments tab, game list and live table labels.
3. UX-6: add `htmlFor`/`id` to login, signup, forgot/reset forms and `aria-label` to the live table's money inputs and the two search boxes.
4. UX-4: confirm sheet on End Game.
5. UX-5: move toasts to the bottom on the live route and lengthen money Undo to 8-10s.
6. UX-9: "Game in progress, resume" card on `/games` and hide/guard Start New Game while live.
7. UX-12 and UX-24: proper error and empty messages on `/games`, `/players` and `/games/poll`.
8. UX-13: make login/signup `main` `relative` (or put the back link in flow).
9. UX-18: unify "Home"/"Dashboard" and "Changelog"/"What's New", use en-GB for Member Since and changelog dates, "rebought", and a £ on rebuy buttons.
10. UX-15: gate the marquee RAF loop and the logo shimmer on `prefers-reduced-motion`.
11. UX-19: don't print raw `error.message` on `error.tsx`; reword the "Phase A migration" messages.
12. UX-8 (small version): a "You owe £X" chip on `MyStatsStrip` linking to `/account#balance`.

## Bigger redesigns
- UX-1: restructure the live table for phones (roster first, sticky totals, compact cashed-out rows, action bar with Level and balance).
- UX-3: replace Auto-Balance with a "who's wrong?" reconciliation sheet.
- UX-7: rework poll voting (Yes/Maybe/No sheet, accessible day cells, fewer months at once).
- UX-11: a proper first-run path (land on Me with the Welcome card, name matching with "Did you mean", host-approved account linking).
- UX-16/17: shared Modal and ConfirmSheet components.

## Things checked and found good (no action)
- Money formatting is centralised and consistent (`src/lib/money.ts`, proper minus sign, thousands separators).
- Live table recovery: tap an event to fix it, undo for bust/rebuy, wake lock, save indicator, wall-clock timer.
- Bottom tab bar: 44px targets, `aria-current`, live strip, safe-area padding; skip link present; focus ring defined; `prefers-reduced-motion` CSS exists for all CSS animations.
- Sign-in nudge and install card avoid showing at the same time; the nudge never shows on the live table.
- Error/404/offline pages are on-brand, with working retry/back links.
- Previously fixed items (season names, zero-flash on Home) look done. One caveat: `/games` and `/players` still flash a skeleton because they load in the browser (the earlier review's server-loading item covered Home, Leaderboards, Stats and profiles only).
