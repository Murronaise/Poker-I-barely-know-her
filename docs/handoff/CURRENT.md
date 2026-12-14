# Where things stand

**When / who:** 13 Dec 2026, Claude Sonnet 5, working autonomously through
Toby's backlog (`docs/site-review-2026-12-11.md`) after he said "continue for
another hour, don't prompt me for anything." Not handing off because of a
usage limit — just the natural state of a long autonomous stretch. Everything
below is accurate as of the last merge in this stretch.

## Live state

- **Live: v2.12.0.** Nothing has been pushed to `origin/main` across two
  sessions now (the 12 Dec session's quick-fixes/achievements/chip-discrepancy
  batch, AND everything since) — `v2.12.1` through `v2.12.47` are all
  sitting in local `main` only, F6, G4, E10, H4, H7, G5, H6 (test-only, no
  version bump), F7, G1, E7 and part of F9 included (their worktree
  branches, where there was one, have been merged in and deleted).
- **Five migrations are written but NOT applied to the live Supabase project**
  (`xoieumkfbuslquqgkeox`), each clearly marked `-- STATUS: NOT YET APPLIED`
  at the top, each with app code that fails soft if the table/column/function
  doesn't exist:
  - `supabase/migrations/20261212_backups_bucket.sql` (A4, full backup export)
  - `supabase/migrations/20261213_cron_runs.sql` (F5, cron job "last run" status)
  - `supabase/migrations/20261213_game_events.sql` (B10, rebuy/bust log)
  - `supabase/migrations/20261213_live_games_cas.sql` (B5, see below — a
    `version` column + an atomic check-and-write RPC for `live_games`)
  - `supabase/migrations/20261214_chip_count_requests.sql` (chip-count
    requests, see below — new `chip_count_requests` table)
  - (several more were added later in this same stretch by individual
    feature write-ups below — e.g. `20261214_polls_created_by_nullable.sql`,
    `20261214_polls_weekend_start_unique.sql`,
    `20261214_game_settlements_amount.sql` (B3 full fix, see "Built 14 Dec"
    below) — this list above is the original five from earlier in the day,
    not a live total; check each feature's own bullet for its migration.)
- **Local `main`** has every one of these merged, `npm run check` green after
  every single merge (no exceptions this session — every subagent's work
  passed review and checks on the first or second pass).

## Investigated 14 Dec, no code change: D4 (the Framer Motion half)

D4's own backlog text flagged this as "needs checking" on ROI, so measured
before building anything, in worktree `wt-d4-motion-slim`, branch
`feat/d4-motion-slim`. **Conclusion: don't build the backlog's suggested
fix — it doesn't work, and a real one would be too risky for what it saves.**

- **The size claim is real but the backlog's diagnosis is wrong.** The
  backlog blames `MotionProvider.tsx` (the `<MotionConfig reducedMotion="user">`
  wrapper in the root layout) for forcing framer-motion onto every page,
  including login. Grepping confirmed framer-motion really is in every
  route's bundle (its vendor chunk is 130,642 bytes raw / 43,102 bytes
  gzipped, measured from the actual `next build --webpack` output, not an
  estimate) — but `MotionProvider` isn't why. Six *other* components mounted
  unconditionally in `src/app/layout.tsx` — `NavBar`, `BottomTabBar`,
  `PullToRefresh`, `SignInNudge`, `InstallPrompt`, `PollLoginPrompt` — all
  `import { motion, ... } from "framer-motion"` directly and eagerly, and
  all render (and in `NavBar`'s and `PullToRefresh`'s case, animate
  immediately on mount — the nav bar's slide-down entrance, the shimmering
  wordmark, the pull-to-refresh drag) on literally every route, login
  included. Those six alone are enough to force the framer-motion chunk
  into every page's initial JS regardless of what `MotionProvider` does.
- **Proved it by actually building the backlog's suggested fix and
  measuring, not just reasoning about it.** Made `MotionProvider` lazy
  (`next/dynamic(() => import("framer-motion").then(m => m.MotionConfig), { ssr: false })`)
  and rebuilt. Result: the login page's First Load JS got **bigger**, not
  smaller — 340,728 bytes gzipped vs. 336,007 baseline (+4,721 bytes), because
  `next/dynamic`'s loader machinery adds its own overhead while the full
  framer-motion vendor chunk (now 3695-*, 46,607 bytes gzipped) still shipped
  on login anyway, still pulled in eagerly by the six other components above.
  Only a tiny, newly-split `MotionConfig`-only chunk (18,674 bytes gzipped)
  actually became lazy — and it wasn't on login's initial chunk list either
  way, so it bought nothing. Reverted the experiment; `MotionProvider.tsx` is
  back to its original, unmodified state.
- **What an actual fix would need, and why it wasn't attempted:** lazy-
  loading framer-motion for real would mean touching all six of those
  always-mounted chrome components too, not just `MotionProvider` — a much
  wider blast radius than the backlog implied, hitting code that animates
  immediately and visibly on every single page load (nav entrance, logo
  shimmer, mobile menu open/close, bottom tab bar, pull-to-refresh's drag
  mechanics, the install prompt and sign-in nudge sheets). That's exactly
  the kind of risk-for-reward trade this session's standing discipline says
  not to take for a Nice-tier bundle-size item, and it directly risks the
  animation patterns `AGENTS.md` says never to break.
- **The alternative (`LazyMotion`/the smaller `m` component) was also
  considered and ruled out**, per the same reasoning: `grep` found 46 files
  across the app importing `motion`/`AnimatePresence`/`useReducedMotion`
  directly from `framer-motion` — switching the app over to the slimmer API
  would mean rewriting dozens of call sites, not a clean low-risk swap.
- **Net: D4's chart half (shipped v2.12.3) is the real, worthwhile part of
  this backlog item.** The animation half, as actually measured in this
  codebase, has no safe way to realize the backlog's estimated saving — mark
  it investigated and closed, not "still open," unless a future session is
  willing to take on rewriting the root-layout chrome components themselves.
  No changelog entry added (backend/performance, not player-facing — same
  pattern as D1-D3/D5-D7, none of which added one either; confirmed by
  checking `src/lib/changelog.ts` before deciding). `npm run check` green
  (vitest/eslint/build/tsc) on the final, unmodified code.

## Built 14 Dec, merged into local `main` this stretch

- **v2.12.49 F8** — Self-service "Delete my account". Built in worktree
  `wt-delete-account`, branch `feat/delete-account`, off a fresh `main` —
  not yet reviewed/merged by a main session, and per the standing rules, not
  pushed to `origin/main`. A new "Danger Zone" section at the bottom of
  Account (`src/components/DeleteAccountSection.tsx`), separated from the
  Session card by a border + margin so a mis-tap near Logout can't land on
  it, with a de-emphasized trigger that only opens a sheet — nothing deletes
  on a single tap. The sheet requires typing `DELETE` before the actually
  destructive button enables, same two-step spirit as the existing
  Delete-Game confirm modal in `HistoryActions.tsx` (reused its exact
  overlay/modal styling), and names what is and isn't removed ("your
  account, login and saved payment details are removed; your game history
  stays, listed under your name").
  - **Server side**: `POST /api/account/delete`
    (`src/app/api/account/delete/route.ts`) takes no request body at all —
    it reads the caller's own id from
    `createSupabaseServerClient().auth.getUser()` and never trusts a
    client-supplied id, so it can only ever delete the signed-in caller's
    own account. The actual decision logic (admin-block check, the
    `deleteUser` call, graceful failure handling) lives in
    `src/lib/delete-account.ts` so it's unit-testable with a mocked
    Supabase client, same shape as `game-confirm.ts`/`game-confirm.test.ts`.
    Deletion itself is `serviceClient.auth.admin.deleteUser(user.id)` via
    the existing `createSupabaseServiceClient()`.
  - **Game history confirmed untouched**: read `create_games_tables.sql`
    directly — `games`/`game_players` have no FK to `auth.users` at all;
    `game_players.player_name` is a plain TEXT column (case-insensitively
    unique per game). Deleting the auth user can't cascade into it.
  - **Traced every `REFERENCES auth.users(id)` in `supabase/migrations/`**
    myself rather than trusting the brief: CASCADE on `users`,
    `notification_preferences`, `rsvps.user_id`, `push_tokens`,
    `web_push_subscriptions`, `chip_count_requests.user_id` (so a deleted
    account's own past declined chip-count requests — the "past miscounts"
    signal — go with it; accepted, since that table is keyed by `user_id`,
    which this feature removes, not by name) and `payment_claims.claimed_by`
    (a deleted account's own claims vanish with it, same judgment call).
    SET NULL on `games.created_by`, `live_games.created_by`,
    `game_settlements.settled_by`, `payment_claims.resolved_by`,
    `polls.created_by`, `site_visits.user_id`, and the
    `phase_c_admin`/`phase_a_settlement`/`phase_e_media` audit columns.
  - **Real latent bug found and handled**: `polls.created_by` is
    `NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL` — a
    contradiction Postgres only catches at delete time. Checked every
    `INSERT INTO polls` in the codebase (there's exactly one,
    `POST /api/polls/initialize-calendar`, admin-gated) — so only an admin
    who's run that route can hit it, almost certainly including Toby's own
    account. `delete-account.ts` catches *any* `deleteUser` failure
    (whatever the cause) and returns the same friendly "contact Toby"
    message, never a raw Postgres error. Also wrote the one-line fix as
    `supabase/migrations/20261214_polls_created_by_nullable.sql` (NOT YET
    APPLIED, per the standing rule) — the app doesn't depend on it landing,
    it just makes the affected admin's delete actually succeed instead of
    failing soft.
  - **Admin self-delete blocked**: `src/lib/auth.ts` has no hard-coded
    admin email — `is_admin` is a plain roster column on `public.users`, so
    more than one account could be admin. `deleteOwnAccount()` calls the
    existing `isAdminDb()` first and refuses with a clear message
    ("ask another admin to remove your admin flag first, or ask Toby to
    delete this account directly") for ANY admin account, not just one
    fixed email.
  - **Tests**: `src/lib/delete-account.test.ts` — missing id, admin-block
    (and that it never calls `deleteUser`), a clean delete that checked
    *exactly* the caller's own id was used (not the email, not anything
    else), the polls-bug error turned into the generic friendly message
    (and that the raw Postgres text never reaches the returned JSON, only
    the server log), any other `deleteUser` failure also turned generic,
    and that the admin lookup itself failing closed still lets a real
    player's delete through. `npm run check` green (vitest/eslint/build/tsc).
  - **Verified live, what's reachable signed-out**: built and ran the real
    production server (`next start -p 3202`), confirmed `/account` still
    redirects a signed-out visitor to `/login` with no new console/server
    errors (one pre-existing, unrelated console error — "unknown error
    fetching the script" — reproduces on `/` too, confirmed not caused by
    this change), and confirmed `POST /api/account/delete` returns a plain
    401 with no body parsing at all for an unauthenticated request.
    **Not live-verified** (per the standing rule — never sign in as the
    real admin account or create/delete a real or throwaway account against
    the actual Supabase project `xoieumkfbuslquqgkeox`, since that's
    production, not a sandbox): the confirm-sheet's own rendering as a
    signed-in player, the actual `deleteUser` call succeeding, the
    admin-block message appearing for a real admin session, or the
    `polls.created_by` migration being applied. Verified instead by careful
    code review and the unit tests above.

- **v2.12.51 F9 (the last two banter-extra sub-picks — the Hall of Records
  card, the third, already shipped as v2.12.43)**. Built in worktree
  `wt-f9-banter-extras`, branch `feat/f9-banter-extras`, off a fresh `main` —
  not yet reviewed/merged by a main session, and per the standing rules, not
  pushed to `origin/main`.
  - **Read this bit first: "story of the night" needs B10's event log, which
    is NOT YET APPLIED to production.** `supabase/migrations/20261213_game_events.sql`
    is still unapplied (see "Live state" above), so `game_events` doesn't
    exist in production yet — every game's event log reads back as `[]`
    there right now, which means **none of the three "story of the night"
    lines show on any game today**, not a bug. The code is built correctly
    against the real log (`src/lib/story-of-night.ts`) and will light up on
    its own, per game, the moment the migration is applied and a game is
    played with it live — no further code change needed. Confirmed this is
    really what happens: built the production server locally and checked a
    real finished game's history page shows neither the new "Story of the
    night" card nor the pre-existing B10 "Game log" card (same root cause,
    same honest absence) with no console/server errors.
  - **Rivalry share picture**: new `GET /api/share/rivalry?a=<name>&b=<name>`
    (`src/app/api/share/rivalry/route.tsx`) — a 1200x630 landscape card (same
    format as `/api/share/game/[id]` and `/api/share/poll`, not the portrait
    results-poster format), built from this app's real `next/og` pieces
    (`OgFrame`, `Avatar`, `StatTile`, the vendored local Geist fonts from D3)
    rather than the reviewed mockup's raw CSS — the mockup's layout/copy
    (names + avatars, head-to-head count, win/loss record, net lead) carried
    over, its exact styling didn't. Data assembly is a pure, unit-tested
    function (`src/lib/rivalry-poster-data.ts`, `computeRivalryCardData`),
    separate from the Satori JSX, same split `game-poster-data.ts` already
    uses for the results poster. **Share button**: `ShareRivalryButton.tsx`,
    new "Share" button at the top of the Face-off card on `/rivals`
    (`RivalsView.tsx`), reusing the exact `navigator.share`-with-file pattern
    `ShareAwardsButton.tsx` already uses for the awards-night card (not
    `ShareGamePosterButton.tsx`'s WhatsApp-caption variant — there's no
    editable game to caption here). **Not enough history gate**: reuses the
    existing `MIN_SHARED_GAMES_FOR_RIVAL` (3) constant from `rivalries.ts` —
    the same threshold the profile page's best-opponent/nemesis picks already
    use — rather than inventing a separate number for sharing; the button
    itself only renders once a pairing clears it, and the route independently
    re-checks the same threshold server-side (404 + `x-poster-empty`, same
    pattern as the other poster routes, if hit directly below it).
    **Verified live** against real production data: fetched the route for
    the real "Toby vs Kai" pairing and visually inspected the PNG (both
    avatars, names, nets, "games together"/"X leads"/"net lead" tiles all
    correct against the real head-to-head numbers), confirmed the Share
    button renders on `/rivals?a=Toby&b=Kai`, and confirmed an unknown/made-up
    name correctly 404s.
  - **Story of the night — exact definitions** (`src/lib/story-of-night.ts`):
    **First out** — earliest `bust` row's player, with minutes from the
    game's `start` event to that bust; omitted with no event log, no `start`
    row, or no bust at all. **Most rebuys** — a real per-player COUNT of
    `rebuy` rows from the log (not the buy-in-total estimate
    `src/lib/awards.ts`'s "Rebuy Royalty" award uses — see that file's own
    comment flagging this as "an easy follow-up once the migration's
    applied"). **Biggest comeback** — the hardest one, because the event log
    records money going IN (buy-ins/rebuys, with timestamps) but has no
    "cash out" event and no live chip-stack/running-position signal at all.
    Chosen definition: a player's running position during the night is
    `-(cumulative buy-ins/rebuys so far)` — every pound invested and not yet
    recovered counts against them until they actually cash out. Since that
    cumulative total only grows, the "low" point is always right after their
    LAST buy-in/rebuy of the night; the final point is their real result
    (cashOut − buyIn, from the actual saved totals, since the log can't
    supply it). The "comeback" is the swing from that low to the final net,
    only counted when the low clears a £5 threshold
    (`COMEBACK_THRESHOLD_PENCE`) and the final net is positive. This is an
    honest approximation, not a true "down-then-up during play" signal (it
    can't tell a player who lost early and clawed back apart from one who won
    early, lost it, then won again) — documented as such in the code; it's
    the best signal this data supports without continuous chip-stack
    telemetry the app doesn't have. An `undo`'d bust/rebuy is excluded from
    all three lines (a corrected mis-click shouldn't make someone "first
    out" or inflate a rebuy count). Shown on the results page
    (`StoryOfTheNightCard` in `GameHistoryDetails.tsx`, next to the existing
    `GameLog` card) and on the results poster (extra lines under the winners
    celebration in `/api/share/game-poster/[id]/route.tsx`) — each line is
    independently omitted when its own condition doesn't hold, and the whole
    section renders nothing when all three are null.
  - **Poster layout bug found and fixed while verifying live**: the poster's
    canvas height was fixed (1080×1350); adding the "story of the night"
    block without growing the canvas pushed the closing "Lost tonight? / Open
    the app to pay" card below the bottom edge, silently clipping it out of
    the PNG entirely. Fixed by growing the canvas by a fixed `STORY_EXTRA_H`
    (230px) only when `hasStory()` is true, instead of compressing anything
    else. Caught this by temporarily feeding the route fake story data
    locally (never committed) and inspecting the rendered PNG — a real
    rendering issue the unit tests alone couldn't have caught, since they
    only cover the pure derivation logic, not the Satori layout.
  - **Tests**: `src/lib/story-of-night.test.ts` (first out / most rebuys /
    biggest comeback, each covering: no events at all, the relevant "nobody
    did X" case, the real case, an undone event excluded, a threshold miss
    and hit for the comeback, a tie broken deterministically, and a
    single-player game) and `src/lib/rivalry-poster-data.test.ts` (name
    resolution, same-name rejection, the shared-games threshold gate with
    both the default and a custom override, the full data shape once it
    passes, and a dead-even net lead leaving `leader` null independently of
    who's ahead on games). `npm run check` green (vitest/eslint/`next build
    --webpack`/tsc).
  - **The existing buy-in-estimate "Most rebuys" award — left untouched,
    deliberately**: `awards.ts` computes its year-long "Rebuy Royalty" award
    by estimating rebuys from each game's final buy-in total against that
    night's modal buy-in, across every game in a season/year. Pointing it at
    the real per-game event log instead would mean fetching `game_events` for
    every game that contributes to an award computation (a real architectural
    change, not a one-line swap — `computeAwards` takes a plain
    `HistoricalGame[]` with no I/O today) — bigger than this round should
    take on, so left alone per the brief's own guidance. This feature's own
    "most rebuys" line is self-contained and only reads one game's log.
  - **Verified live, what's reachable signed-out**: built and ran the real
    production server (`next start -p 3208`) against real production data —
    `/rivals` and the new rivalry share image for a real pairing (see
    above), a real finished game's history page (confirms the "story of the
    night" section stays absent, cleanly, with no errors, exactly as
    expected given B10 isn't applied), and the real results poster for that
    same game (still renders correctly, no story block, since there's
    nothing to show). **Not live-verified**: the "story of the night" card
    and poster block actually appearing with real data, because no game
    anywhere in this environment has a `game_events` row yet — the pure
    derivation logic is covered by the unit tests instead, and the Satori
    layout (including the poster's canvas-height fix above) was checked by
    temporarily feeding the route fake story data locally, never committed.

## Built 14 Dec, NOT yet merged into local `main`

- **H5 (partial — no version bump, pure refactor, not player-facing, so no
  changelog entry, same convention as D1-D3/D5-D7/D4/H6)**. Built in worktree
  `wt-h5-live-table-split`, branch `feat/h5-live-table-split`, off a fresh
  `main` — not yet reviewed/merged by a main session, and per the standing
  rules, not pushed to `origin/main`. This was handed to a dedicated agent
  with explicit instructions to treat caution as more important than
  completeness, given the backlog's own "L/large, risky" sizing and that
  `LiveGameBoard.tsx` had grown to 2,026 lines by 14 Dec (more features
  landed in it this session, including chip-count requests). It deliberately
  stopped after two of the four suggested candidates — 1,474 lines now (27%
  smaller) — rather than forcing a full decomposition.
  - **Player roster rows → `src/app/games/[id]/_live/PlayerRosterRows.tsx`**:
    the `mobileCards`/`tableBody` memo blocks (~300 lines of per-player JSX
    closing directly over component state) became two presentational
    components, `MobilePlayerCard` and `PlayerTableRow`, taking the player,
    rebuy presets and an explicit `PlayerRowHandlers` bundle as props instead
    — same JSX, same handlers, just passed in rather than closed over.
  - **Blind schedule/timer → `src/app/games/[id]/_live/useBlindScheduleTimer.ts`**:
    the schedule/timer state (schedule, maxTime, endsAt, blindLevel,
    smallBlind, bigBlind, the advance-level dialog's edit state), the clock
    effect, `applyScheduleAdvance`, and
    toggle/reset/openConfig/applyConfig/advanceToNextLevel/formatTime moved
    into a hook. `LiveGameBoard` destructures the hook's return using the
    exact same variable names, so the persist-to-cloud effect, the render
    JSX (timer card, mobile strip, `MobileActionBar`, `AdvanceLevelDialog`)
    and `finalizeGame`'s save (which reads `smallBlind`/`bigBlind`) needed no
    changes beyond the destructure itself — a standard low-risk hook
    extraction, not a rename-everything refactor. `showTimerDetails`
    (an E9 mobile-layout toggle), `timerKeysRef` and its keyboard-shortcut
    effects, and `showUndoBanner` itself (shared by bust/rebuy/correction,
    not timer-specific) were deliberately left in `LiveGameBoard`.
  - **Deliberately NOT extracted**: the "Add a player part way through" and
    "Host tools" blocks (seat draw, chip counter, chip-request confirm/
    exchange) — these mutate `players`/`cashOut` directly, the exact
    money-adjacent state the brief said to touch only as verbatim
    relocation. Judged that the safe, verified reduction already achieved
    was a better stopping point than pushing into that coupling under time
    pressure. A future session can follow the same hook-destructuring
    pattern (see `useBlindScheduleTimer.ts`'s header comment) if more size
    reduction is wanted.
  - **`npm run check` green after every single extraction**, not just the
    final one (vitest/eslint/`next build --webpack`/tsc).
  - **Live-verified after every extraction**, using the existing test-game
    mechanism (`?test=1`, `src/lib/test-games.ts`) against a real
    `npx next start -p 3216` build — never a real game, never signed in as
    admin: desktop table and 375px mobile roster cards; rebuy, bust, and
    undo (both the row button and the undo-banner path) on both layouts;
    timer start/pause/reset+undo; the manual advance-level dialog via the
    gear icon, the `B` keyboard shortcut, and Escape to close; the `?`
    shortcuts dialog and `Space`/`R` shortcuts; a real *scheduled* game
    (two 1-minute levels) auto-advancing from Level 1 to Level 2 on its own
    after the level actually ran out, with the correct blinds, event-log
    entry and "Next: Final level · repeats" preview; a resumed game
    continuing its running clock correctly from `sessionStorage`, plus a
    rebuy on that resumed game; and a full End Game → results-screen run
    with the correct buy-in/cash-out/profit numbers (confirms
    `finalizeGame`'s reads of the hook's `smallBlind`/`bigBlind` are intact).
  - **No bugs found or fixed** — this was pure relocation, reviewed line by
    line against the original to confirm zero behavior change, not a
    rewrite. See H5 in the backlog doc for the full write-up and why the
    remaining two candidates were left alone.

- **v2.12.52 E5 (the whole-site "M" pass — the quick pass already shipped as
  v2.12.31)**. Built in worktree `wt-e5-readable-text`, branch
  `feat/e5-readable-text`, off a fresh `main` — not yet reviewed/merged by a
  main session, and per the standing rules, not pushed to `origin/main`.
  Reused the quick pass's own floor exactly rather than inventing a new one:
  read its v2.12.31 diff first (`git show 3f9d9c4`) and confirmed its actual
  shipped convention was a 12px `text-xs` size floor and `text-white/50` for
  faint label/body text (not `/45` as its commit message summary implied —
  the real diffs landed on `/50` for every genuine label, one exception for a
  low-emphasis £-prefix left at `/40`).
  - **Size pass (mechanical, sitewide)**: every Tailwind arbitrary
    `text-[7px]`/`[8px]`/`[9px]`/[10px]`/`[11px]` across `src/` bumped to
    `text-xs`, across ~55 files for the size pass plus a further ~20 files
    for the color-only pass (68 source files touched in total) — grep
    confirmed zero small arbitrary sizes remain except two
    deliberate exceptions (below). Collapsed the resulting redundant
    `text-xs md:text-xs` leftovers (from the common `text-[10px] md:text-xs`
    idiom) back down to a single `text-xs`, which also fixes those labels'
    true mobile size (they were 10px specifically at the 375px width
    `AGENTS.md` calls out as the one to check).
  - **Color pass (judgment-based, not blanket)**: every `text-white/20`
    through `/35` sitewide on real informational text (labels, paragraphs,
    dates, status words, counts) bumped to `text-white/50`. Deliberately did
    **not** touch the far larger set of pre-existing `text-white/40` text —
    the quick pass's own commit message named `/20-30` as the actual problem
    range, `/40` reads fine at 12px+ with the bold/tracking-widest treatment
    this app uses throughout, and bumping every `/40` sitewide would be a
    much bigger, less-targeted change than a Should-tier consistency sweep
    warrants.
  - **Left alone on purpose** (same "deliberate visual hierarchy, not a bug"
    judgment call the quick pass itself made): decorative icon colors
    (chevrons, search/lock/clock glyphs — confirmed by checking each one
    isn't wrapping visible text), disabled/`cursor-not-allowed`/
    `pointer-events-none` states, punctuation separators ("·", "/", "–",
    "→", "vs"), em-dash "no data" placeholders, `AchievementsGrid.tsx`'s
    locked-badge dimming (a deliberate owned/not-owned signal, same spirit
    as disabled-dimming), the poll calendar's muted out-of-range day-cell
    colors (a datepicker convention), `src/app/install/StepVisuals.tsx` in
    full (its own comment already says "Decorative only... every visual is
    aria-hidden" — a hand-drawn look-alike of iOS/Android share-sheet UI,
    not real app content), and two tiny fixed-size avatar-overflow badges
    ("+3" in a 20px circle, in `MeDashboard.tsx` and `home/HomeHero.tsx`) —
    bumping those to 12px risks the digit overflowing the circle.
  - **`npm run check` green** (vitest/eslint/`next build --webpack`/tsc).
    **Verified live**: production build on port 3210, checked `/leaderboards`,
    `/changelog` (desktop and 375px, both collapsed and expanded states —
    the mobile-only date strip that used to be 10px/`white-30` now reads
    clearly), and `/profile/[player]` (375px — stat tile labels and the
    "Biggest win/loss" dates, previously `white-30`, now readable). Money
    screens, games list and live table spot-checked unchanged (still at the
    quick pass's own v2.12.31 styling, untouched by this pass).
  - Changelog entry added as v2.12.52. **Version numbers will very likely
    collide at merge time** — see "Watch out" below; this is the expected,
    already-documented pattern, not a mistake to fix pre-emptively.

- **v2.12.53 B3 (full fix)**. Built in worktree `wt-b3-payment-amounts`,
  branch `feat/b3-payment-amounts`, off a fresh `main` — not yet
  reviewed/merged by a main session, and per the standing rules, not pushed
  to `origin/main`.
  - **Investigated first, and the ground had shifted since B3's quick-step
    shipped**: the backlog's full-fix text still talks about a "pending
    claim" and a "claimed amount" check, but G5 (v2.12.44) removed the
    entire self-serve "I've paid" payment-claims feature per Toby's I9
    answer — `payment_claims`, its confirm route, and the quick-step's
    "refuse if the claimed amount no longer matches" check all went with
    it. So the full fix only has one surviving concept to extend: the
    admin's own tick in `game_settlements`.
  - **Schema decision**: one new nullable column,
    `game_settlements.settled_amount_pence` (signed, same convention as
    `src/lib/ledger.ts` — negative = player owed the admin, positive = admin
    owed the player), added by
    `supabase/migrations/20261214_game_settlements_amount.sql` (**NOT YET
    APPLIED**). Nullable so an old tick (made before this column existed, or
    on an environment where the migration isn't applied yet) reads back as
    "nothing to compare" — plain "Paid", never a fabricated warning. Chose a
    signed single column over a magnitude-only one so direction survives
    too (needed to tell "now owes more" apart from a rarer direction-flip
    edge case, which is deliberately NOT given the specific "owes more"
    wording — see `computeTickStaleness`'s own comment for why).
  - **The pure math** lives in `src/lib/settlement-amount.ts`:
    `computeGameSettlementAmountPence(game, playerName)` (mirrors the exact
    pokerNet/food-share math `src/app/games/history/[id]/page.tsx` already
    uses to build its `settlements`/`payouts` arrays — not reinvented) and
    `computeTickStaleness(settled, storedSignedPence, liveSignedPence)` (the
    paid-vs-now-owed diff, conservative: only flags "stale" when both
    amounts are known, the direction hasn't flipped, and the live amount is
    strictly greater than what was paid). Unit-tested in
    `src/lib/settlement-amount.test.ts`.
  - **Server-side enforcement**: marking a player paid no longer inserts
    directly from the browser client. It now calls
    `POST /api/settlements/mark-paid` (new), which checks the caller is an
    admin via the cookie session, loads the authoritative game (DB row, or
    the hardcoded seed array for an older game — same resolution the
    history page itself uses), and computes the amount to store itself from
    that data. The request body only ever names which player on which game
    — it carries no amount at all, so there's no value for a client to
    fake. Un-ticking and the game-wide "Reset" still write directly via the
    existing admin-only RLS policy, unchanged — neither writes an amount, so
    there was nothing to move server-side there.
  - **Fails soft**: both the read path (`fetchSettlementRecords` in
    `settlements-db.ts`) and the write path (the new route) catch Postgres
    42703 naming `settled_amount_pence` and fall back to the base
    columns/insert, the same pattern `games-db.ts`'s
    `isMissingChipDiscrepancyColumn` established for `chip_discrepancy_pence`.
  - **UI**: `src/app/games/history/[id]/GameHistoryDetails.tsx` computes the
    staleness per row (flipping the sign of the already-computed
    `settlements[].pence`/`payouts[].pence` magnitude to match
    `ledger.ts`'s convention) and swaps the green "Paid {time} ago" line for
    an amber "Paid £X, now owes £Y more" (or "now owed £Y more" on the
    payouts side) when stale. `HistoryActions.tsx`'s existing Edit-modal
    warning (the B3 quick-step) got a one-line copy update since it used to
    say editing "won't update" a tick at all — now it does, visibly, via
    this staleness line.
  - **Verified live (read-only against real production data)**: built and
    ran the real production server (`next start -p 3212`) and loaded a real
    game with existing ticks (`h718u9q`, 6 rows in `game_settlements`,
    `settled_amount_pence` genuinely absent in production) — the Payments
    tab rendered cleanly (plain "Paid" badges, no server/console errors),
    confirming the fail-soft column-missing path actually works against the
    real schema, not just in a mocked test. Also confirmed
    `POST /api/settlements/mark-paid` returns a plain 401 with no DB write
    for an unauthenticated request (checked `game_settlements`' row count
    for that game before and after — unchanged). **Not live-verified**
    (per the standing rule — this session doesn't sign in as the real admin
    account): the actual mark-paid round trip succeeding and writing a real
    amount, the staleness banner appearing after a real edit to a real
    ticked game, and the migration being applied. Covered instead by the
    unit tests above and careful reading of the route/UI wiring.
  - `npm run check` green (vitest/eslint/`next build --webpack`/tsc).

- **v2.12.54 F10 (the "wrap" half — the "check" half shipped 13 Dec, see
  above)**. Built in worktree `wt-f10-quarterly-wrap`, branch
  `feat/f10-quarterly-wrap`, off a fresh `main` — not yet reviewed/merged by
  a main session, and per the standing rules, not pushed to `origin/main`. A
  design mockup was published and approved first (per the standing rule),
  then built to match it closely.
  - **Quarter-scoped awards**: `computeQuarterAwards(games, season, now)`
    in `src/lib/awards.ts` reuses the yearly Awards Night's exact
    scoring/tie-break logic — `computeAwards` was refactored (not rewritten)
    to extract `buildPlayers`/`biggestWinnerAward`/`luckiestNightAward`/
    `rebuyRoyaltyAward` as shared internal helpers, with `awards.test.ts`
    confirming the refactor changed nothing about the yearly night's output.
    The quarter version calls those same helpers over `seasons.ts`'s
    `gamesInSeason` instead of a calendar-year filter. Kept 4 categories,
    matching the approved mockup: hero **Quarter Champion** (via
    `computeSeason`, so it uses the exact same `MIN_NIGHTS_FOR_CHAMPION`
    eligibility the Season Race widget and the yearly recap's Season
    Champions row already use), **Biggest Winner**, **Luckiest Night**,
    **Rebuy Royalty**. Dropped Most Improved and Iron Man (need more
    nights/attendance than a quarter gives) and Comeback Kid/Felt Collector
    (kept a Nice-tier feature's category count tight). Gave the hero its own
    `"quarter-champion"` award id rather than reusing the yearly night's
    `"season-champion"` — caught live (see below) that the latter's quip
    pool has a hardcoded "Q4 belongs to them" line that doesn't make sense
    for, say, a Q1 wrap.
  - **The wrap page**: new route `/recap/[year]/[quarter]` (e.g.
    `/recap/2026/q1`), consistent with the existing `/recap/[year]`
    convention. Reuses `AwardsNight.tsx`'s card grid completely unmodified
    in its scoring/layout — only gave it three new optional props
    (`heading`, `subtitle`, `shareButton`) so a caller can override the
    "{year} Awards Night" default without `/recap/[year]/page.tsx` changing
    at all (it still just passes `year`). A quarter still in progress 404s
    (`isSeasonFinished` gate) rather than showing a live leaderboard
    duplicate of Season Race/Season Champions.
  - **Share button**: `ShareWrapButton.tsx` + `GET
    /api/share/wrap/[year]/[quarter]`, the same `navigator.share`-with-file
    pattern as `ShareAwardsButton.tsx`/`/api/share/awards/[year]`. Its
    canvas height is sized to the wrap's own (≤4) row count instead of
    reusing the yearly card's fixed 1350px — caught live that doing
    otherwise left a large empty bottom margin on every wrap image.
  - **Home banner**: `QuarterWrapBanner.tsx`, same component family as
    `YearlyRecapBanner.tsx`, surfacing the most recently finished quarter
    (within a 45-day window, `src/lib/quarterly-wrap.ts`'s
    `mostRecentFinishedQuarter`) until its wrap is opened. "Opened" is
    tracked in localStorage (`src/lib/wrap-opened.ts`) — the wrap page marks
    itself opened on render via a tiny client component
    (`MarkWrapOpened.tsx`), since the page itself is a server component.
  - **The cron**: new daily `/api/cron/quarterly-wrap`, registered in
    `vercel.json` (there's no Vercel "every 1 Jan/Apr/Jul/Oct" schedule, so
    the route itself decides via `quarterToWrapToday` — pure, date-only,
    unit-tested — whether today is within the first few days of a new
    quarter). Sends exactly one push via the existing `push_sends`
    idempotency ledger, keyed `"quarterly-wrap":"<season id>"` — same shape
    as `settlement-reminders`/`rsvp-reminders`, so firing more than once in
    the catch-up window still only ever sends once. Fails soft against
    `cron_runs` (F5's still-unapplied migration — same `recordCronRun`
    helper every other cron route already uses, no special-casing needed
    here). No new notification-preferences toggle: the push reuses the
    existing "Results" type (closest existing match — "when a game you
    played is settled") rather than adding a new switch, per the backlog's
    own "no new settings UI" scope rule.
  - **Tests**: `src/lib/quarterly-wrap.test.ts` (quarter-boundary math
    including the January-rollover edge the real Q4→Q1 case depends on, the
    send window, push copy, "nobody qualifies" no-send case, banner
    window/no-games cases), new `computeQuarterAwards` tests appended to
    `awards.test.ts` (date-range filtering, hero-always-first, the exact
    category allowlist, byte-for-byte agreement with the yearly night's
    scoring on the three shared categories, missing-hero-keeps-others, a
    non-Q4 quarter), and `parseQuarterRouteParams` tests appended to
    `seasons.test.ts`. `npm run check` green (vitest/eslint/`next build
    --webpack`/tsc).
  - **Verified live against real production data** (read-only, `next start
    -p 3214`): `/recap/2026/q1` and `/recap/2026/q2` render real award cards
    with a real Quarter Champion; `/recap/2026/q3` correctly shows no hero
    (confirmed against the yearly recap's own Season Champions widget, which
    independently also shows "No champion" for that same quarter) while
    still showing the other three awards; `/recap/2026/q4` (in progress) and
    a bogus quarter both correctly render "not found" content (the page's
    HTTP status is 200 for this either way — a pre-existing quirk shared
    with `/recap/[year]`'s own `notFound()` in this Next.js version, not
    something new); the share route gives a real 404 status for those same
    two cases and a real PNG otherwise; the Home banner correctly stays
    hidden right now (Q3 ended outside its 45-day window, Q4 isn't
    finished), alongside the real December `YearlyRecapBanner`. Caught and
    fixed two real bugs this way (the quip leak above, and the share
    image's canvas height) — both now covered by the description above.
    **Not live-verified** (per the standing rule — never send a real push):
    the cron's actual send. Confirmed instead that its auth gate rejects a
    missing/wrong `CRON_SECRET` exactly like every other cron route, and
    covered "who gets selected / what the message says / idempotency" with
    the pure unit tests above.
  - Changelog entry added as v2.12.54.

- **v2.12.48 Chip-count requests** (new feature agreed with Toby directly in
  conversation, 14 Dec 2026 — not from `docs/site-review-2026-12-11.md`, so
  there's no backlog checkbox for it). Built in worktree `wt-chip-requests`,
  branch `feat/chip-requests`, off a fresh `main` — not yet reviewed/merged
  by a main session, and per the standing rules, not pushed to `origin/main`.
  One mechanism, two uses: a player counts their own chips on their phone and
  sends it as a *request*; the host independently re-counts the same chips
  and either confirms (applies it for real) or declines (nothing applies,
  recount and resend). The host is always the one who actually writes the
  live game — players only ever write a request row, never `live_games`
  itself, so the existing single-writer/CAS model is untouched.
  - **Use 1 — final count**: replaces the host typing every player's
    cash-out by hand. Confirming sets that player's `cashOut` exactly the
    way `ChipCounter`'s `applyChipCounts` already does. No new event-log
    entry (typing a cash-out today logs nothing either).
  - **Use 2 — mid-game exchange**: a player asks to trade small chips for
    bigger ones *through the host*, not player-to-player (Toby's policy
    going forward — unchecked player-to-player consolidation is a real
    source of the chip discrepancies he's traced). The two sides must
    balance in £ before it can even be sent. Confirming updates the
    player's chip breakdown (net value unchanged — no `cashOut`/discrepancy
    impact) and logs a new `"exchange"` event, so it shows up in both the
    live event log and the post-game history card.
  - **New table** `chip_count_requests`
    (`supabase/migrations/20261214_chip_count_requests.sql`, NOT YET
    APPLIED): RLS follows the same direct-`auth.uid()` pattern as
    `create_payment_claims.sql` (player inserts/cancels their own row,
    admin-only confirm/reject), with a CHECK constraint making the
    pending/cancelled/resolved state machine self-enforcing. Deliberately no
    FK to `live_games`/`games` — the live row is deleted on finalize, but
    a player's past-declines history has to survive across games.
  - **"Past miscounts" badge** (host-only, next to a player's name when
    reviewing their request): derived live from the count of that player's
    own past `rejected` rows (`countDeclinedRequests` /
    `fetchDeclinedCount`) — never a separately-maintained counter, so it
    can't drift from the real history.
  - **Player UI**: `ChipRequestSheet.tsx`, opened from a new "Count your
    chips" button on `/watch` (`LiveSpectatorBoard.tsx`). Reuses
    `ChipCounter`'s `CountInput`/`ChipSwatch` (now exported for this) and
    the live snapshot's own chip set.
  - **Host UI**: `ChipRequestsPanel.tsx`, a pending-count pill + review sheet
    wired into `LiveGameBoard.tsx` near the existing chip-balance flag;
    Realtime via `usePendingChipRequests`/`useMyChipRequest`
    (`src/lib/chip-requests-db.ts`), mirroring `live-spectator.ts`'s
    channel + poll-fallback shape.
  - **Renamed** the game-history "Rebuy & bust log" card to "Game log"
    (`RebuyBustLog.tsx` → `GameLog.tsx`) now that it also shows confirmed
    exchanges.
  - `npm run check` green (vitest/eslint/build/tsc). New unit tests in
    `src/lib/chip-requests.test.ts` (balance checks, claim parsing/matching,
    the exchange-delta helper, the declined-count derivation, event-text
    formatting).
  - **Live-verified**: `/watch` signed-out still shows the existing
    "Sign in to watch" notice with no console/server errors (the new button
    and sheet are gated behind the same "live" status every other
    spectator control already is, so a signed-out visitor never reaches
    them). **Not live-verified** (can't be, without two real signed-in
    sessions — a player and the admin/host — which this session doesn't
    create per the standing rules): the actual submit → independent
    recount → confirm/decline round trip, Realtime delivery between two
    real devices, and the migration itself being applied. The migration's
    SQL was read through carefully for self-consistency instead.

- **v2.12.49 C7 (14 Dec)** — the four small, independent, behind-the-scenes
  fixes from the backlog's C7 batch. Built in worktree `wt-c7-small-fixes`,
  branch `feat/c7-small-fixes`, each of the four pieces delegated to its own
  helper agent in parallel (Opus for the one with a real DB-design decision,
  Sonnet for the rest, per the mix-models rule) since the four touch
  entirely disjoint files; reviewed file-by-file by the main session and
  `npm run check` re-run independently before merging.
  - **Duplicate "Yearly Calendar" poll race (the one DB-touching part)**:
    confirmed real — `initialize-calendar/route.ts`'s check-then-insert has
    a genuine gap. Fixed with
    `supabase/migrations/20261214_polls_weekend_start_unique.sql` (NOT YET
    APPLIED): a **plain** unique index on `polls.weekend_start_date`, not a
    partial one. Checked read-only against production first: 5 rows total,
    0 shared dates, and the only 3 non-yearly-calendar rows are historical
    (pre-G1 weekend-by-weekend polls); grepped `src/` and confirmed
    `initialize-calendar/route.ts` is the only remaining code that inserts
    into `polls` at all (G1 removed the old create/re-poll pages, including
    whatever used to auto-create those historical rows) — so nothing can
    ever create a new row that collides with a yearly `YYYY-01-01` row,
    making the plain index safe (worth knowing: 2027-01-01 really is a
    Friday, so this would have been a live risk if that old mechanism still
    existed). The route now catches Postgres `23505` on insert and answers
    `{ ok: true, created: false, pollId }` by re-reading the winning row,
    same shape as the existing "already initialized" branch, instead of a
    500. New `src/lib/yearly-calendar-poll.ts` (unit-tested with a mock
    Supabase client, same pattern as `rsvp-reminders.test.ts`). **Not
    verified live**: reproducing the actual two-concurrent-requests race
    needs the migration applied to a live table — can't do that here.
  - **Calendar feed (`/api/calendar.ics`) growing forever, plus RFC 5545
    faults**: the historical-games loop had no limit — capped to the last
    365 days (a "season of scroll-back" without unbounded growth), without
    shrinking the separate `playedDates`/`emittedDates` dedup set used above
    it, so an 11-month-old game still correctly suppresses a stale
    "confirmed" push for that date even though it no longer gets its own
    VEVENT. `foldLine` was folding at 75 JS UTF-16 code units, not the 75
    UTF-8 octets RFC 5545 actually requires — could split a multi-byte
    character (accent, emoji) mid-byte-sequence for a strict parser; fixed
    in a new shared, unit-tested `src/lib/ics-fold.ts` (iterates by Unicode
    code point so a surrogate pair is never torn across a fold). Added
    `SEQUENCE:0` to every VEVENT in both this feed and the one-off
    `calendar-share.ts` builder (Outlook expects the property to exist at
    all to detect updates to an already-synced event; there's no persisted
    per-event revision counter, so this fixes "property absent" without
    giving real update-detection across edits — noted as a limitation in
    the code). Also found and fixed in the RFC pass: `calendar-share.ts`
    never folded long lines at all (now does, via the same shared helper),
    its `icsEscape` missed `\r` before a bare `\n` on Windows-style input,
    and it was missing the trailing CRLF after `END:VCALENDAR`. The
    deliberate floating-local-time (no TZID) design was left untouched.
    **Live-verified**: fetched the feed from a real `npx next start -p
    3204` against production data — correctly capped (confirmed a real
    2020-12-31 historical game is excluded, 365+ days old), `SEQUENCE:0` on
    every VEVENT, CRLF line endings, floating local DTSTART preserved.
    Incidental finding, not fixed (out of scope for C7, pre-existing): the
    confirmed-poll loop doesn't check `playedDates` before emitting, so a
    poll whose confirmed date has since actually been played can show up
    twice (a timed VEVENT and an all-day historical one) — worth a look
    separately.
  - **TV countdown clock drift**: investigated rather than assumed either
    way. Concluded it's a real, if narrow, risk worth a small, fail-open
    fix — the devices TV mode targets (Fire TV sticks, Chromecast-via-
    browser, smart-TV browsers) can have their wall-clock epoch wrong
    (failed/no NTP, a dead RTC battery, NTP-blocking networks that still
    allow HTTPS) in a way a phone usually doesn't, and this would be a
    silent, steady-state failure (unlike an hours-off clock, which would
    usually break TLS and surface as a connectivity error instead). Added
    `GET /api/server-time` (no auth/DB, just `Date.now()`) and a new shared
    `useServerSyncedNow()` hook (`src/lib/use-server-synced-now.ts`): one
    round trip on mount, offset computed via the midpoint-of-round-trip
    technique (pure, unit-tested `computeClockOffset`), applied for the
    rest of that page's life — not continuous re-syncing, judged
    proportionate for a single poker night. Wired into both `TvBoard.tsx`
    and `LiveSpectatorBoard.tsx` (`/watch`) — sharing it turned out genuinely
    trivial (both had byte-for-byte identical local `useNow()` hooks), so
    it wasn't scoped to TV-only after all. Fails open: if the sync fetch
    fails, the offset stays 0, identical to the old behaviour. **Not
    verified live**: can't test against a real device with a deliberately
    wrong clock in this session; verified via the offset-math unit tests
    and a careful read of the wiring only.
  - **Bank-holiday fetch timeout + UK/UTC date trace**: added
    `AbortSignal.timeout(5000)` to `bank-holidays.ts`'s gov.uk fetch
    (confirmed it coexists with the existing `next: { revalidate }` option,
    and that a timeout lands in the same fail-soft `catch` as any other
    fetch error — checked Next's own docs under `node_modules/next/dist/docs`
    per this app's convention). Traced the UK/UTC claim all the way through
    rather than assuming it: **the file itself is a non-issue** — its two
    call sites (`initialize-calendar`'s day-by-day loop,
    `sunday-playable`'s explicit `?date=` parse) both construct pure
    calendar-date `Date` objects, never a genuine "now" moment, so the
    UTC-server-vs-Europe/London mismatch the backlog worried about can't
    actually manifest in this file's own call chain. (Aside, not fixed —
    out of scope: `/api/bank-holidays/sunday-playable` has had zero callers
    anywhere in `src/` since G1 removed the page that used to call it —
    orphaned, same pattern as `payment_claims`.) **The real bug was
    elsewhere**: two of the three duplicated `toIsoDate`/"today" helpers the
    backlog pointed at — `use-next-game.ts` and `PollLoginPrompt.tsx` — used
    the *visiting browser's own* local timezone for "today," never adopting
    the UK-anchored `todayUk()` that `PollsCalendarClient.tsx` already got
    from the E6 fix. A UK player travelling abroad near UK midnight during
    BST could get the wrong "today" on Home's next-game card and the
    post-login RSVP prompt. Fixed by extracting `todayUk()` out of
    `PollsCalendarClient.tsx` into the already-isomorphic, already
    Europe/London-aware `src/lib/format.ts` and importing it in all three
    files, killing the 3-way duplication instead of adding a fourth copy.
    New tests in `format.test.ts` force non-UK runtime timezones (UTC,
    Pacific/Honolulu) via `process.env.TZ` to prove the UK answer isn't
    coincidental.
  - Player-facing bits (the UK-date fix and the lighter calendar feed, plus
    the TV/watch clock correction) got a changelog entry (v2.12.49); the
    race-condition fix and the fetch timeout are pure invisible backend
    hardening and didn't.
  - `npm run check` green (vitest/eslint/build/tsc).

## What shipped today (13 Dec), merged into local `main`, not pushed

In order, each built in its own worktree by a subagent, independently reviewed
(diff read in full, `npm run check` re-run by the main session), then merged:

- **v2.12.45 F7 (14 Dec)** — "After the game" checklist card at the top of the
  admin view on the game history page. Built in worktree
  `wt-after-game-checklist`, branch `feat/after-game-checklist` (not yet
  merged into local `main` — another engineer was working in parallel in
  `wt-remove-weekly-polls` on the unrelated G1 removal, so this branch
  deliberately avoided touching anything under `src/app/games/poll/`,
  `src/lib/polls.ts`, or poll cron/push routes). New
  `src/components/AfterGameChecklist.tsx`, rendered above the existing tabbed
  card in `GameHistoryDetails.tsx`, same `userIsAdmin` gate already used
  elsewhere on that page. 4 rows, not the backlog's 5 — "chase unpaid
  players" merged into "tick payments" since both are the same
  `unpaidCount === 0` condition. Three rows are genuinely data-derived (no
  new queries): results checked (`game.chipDiscrepancyPence`), payments
  collected (reuses the page's existing `unpaidRows`/`unpaidCount`), winners
  paid (new `payouts.every(p => settledPlayers.has(p.to.toLowerCase()))`
  over data already on the page). The fourth, "share the poster", has no
  tracking field anywhere (checked — confirmed no `shared_at`/
  `poster_shared`/`share_count` column exists), so it's an honest
  un-persisted local checkbox, same precedent as H7's PreGameCheck. The card
  only shows when one of the three data-backed rows is actually outstanding,
  not gated on the poster checkbox (which always starts unticked, so that
  would keep the card showing on every visit to every game, including ones
  settled months ago); also suppressed on a soft-deleted game. `npm run
  check` green. Verified live signed-out at desktop and 375px (card
  correctly absent, no new console/server errors); the admin-only render and
  the click-through actions were verified by code review only — this session
  doesn't sign in as the real admin account. See F7 in the backlog doc for
  the full write-up.
- **v2.12.44 G5 (14 Dec)** — Removed the "I've paid" self-serve payment-claim
  feature per Toby's I9 answer (remove, not promote — friends pay by bank
  transfer/cash directly). Built in worktree `wt-remove-payment-claims`,
  branch `feat/remove-payment-claims`. Deleted `PaymentClaimControl.tsx`,
  `PendingPaymentClaims.tsx`, `src/lib/payment-claims.ts`, the
  `/api/payments/claims` API, and the admin "Remind unpaid" flow
  (`RemindUnpaidButton.tsx`, `/api/push/payment-reminder`,
  `src/lib/payment-reminder.ts` — its push body said "tap to mark it paid in
  the app", so it couldn't survive on its own). Moved the one still-needed
  helper, `accountPlayerKeys`, into a new `src/lib/account-roster-keys.ts`.
  The weekly settlement-reminder cron stays, minus its now-pointless
  pending-claim skip step; the results-poster WhatsApp caption's "mark it
  paid in the app" reworded to "settle up". Core balance/ledger logic
  (`computeLedger`, Account page balance, history page settle buttons)
  untouched. `payment_claims` is **not** dropped — `create_payment_claims.sql`
  got a `-- STATUS UPDATE` note marking it orphaned, left for Toby to approve
  dropping later. Reviewed (full diff read file-by-file against the correct
  merge-base, independent `npm run check`, live-verified the changelog entry
  and a settled game's Payments tab) and merged into `main` by the main
  session.
- **v2.12.47 E7 (14 Dec, Nice-tier remainder — the Should-tier form-label
  scope already shipped as v2.12.32, see below)** — Built in worktree
  `wt-a11y-nice-tier`, branch `feat/a11y-nice-tier`. Three sub-items:
  `SuperlativesMarquee.tsx`'s auto-scroll (a manual `requestAnimationFrame`
  loop, not Framer-driven, so the app-wide `MotionConfig reducedMotion="user"`
  never touched it) now checks `prefers-reduced-motion` itself and skips
  starting the loop when it's on, leaving drag/keyboard scrolling untouched;
  `NavBar.tsx`'s shimmering wordmark (animates `backgroundPosition`, also
  outside what `reducedMotion="user"` covers) now reads Framer's
  `useReducedMotion()` (same hook already used by `AwardsNight.tsx`,
  `LifetimeProfitChart.tsx`, `UnlockedAchievements.tsx`, `SeatDraw.tsx`) and
  renders a static gradient instead of animating when it's on. Added a
  concise `sr-only` text summary to all three charts that had none
  (`LifetimeProfitChart.tsx`, `StatsClient.tsx`'s pot-per-session bars,
  `RivalryChart.tsx`) — Recharts already defaults `accessibilityLayer: true`
  in this version (3.8.1) so per-point keyboard nav/announcements existed,
  the gap was a higher-level "what does this chart show" sentence. Checked
  for a "tabs" pattern needing ARIA roles outside `GameHistoryDetails.tsx`
  (owned by another engineer this session) — found none; it's the only place
  that pattern exists, so left untouched as instructed. The Create Game
  player-picker chips (`src/app/games/create/page.tsx`) were `<div onClick>`
  with no keyboard access at all — converted to `<button type="button">` with
  `aria-pressed` (multi-select toggle, not single-selection) and the app's
  standard `focus-visible:ring-2 focus-visible:ring-[#39FF14]/60` ring.
  Reviewed (full diff read file-by-file against the correct merge-base,
  independent `npm run check`) and merged into `main` by the main session.
  **Verified live by the subagent**: the marquee's and the chart summaries'
  live behaviour confirmed in the browser (a patched `prefers-reduced-motion`
  media query plus a client-side remount showed the marquee's transform
  frozen when "on" vs. visibly animating when "off"; the three chart
  summaries read correctly via the accessibility tree/page text on `/`,
  `/stats` and `/rivals`). **Not live-verified**: the logo (Framer's
  `useReducedMotion()` caches the preference once per page load rather than
  listening live, a pre-existing limitation shared by the four other
  components already using it — confirmed by code reading instead) and the
  Create Game player picker (`/games/create` redirects a signed-out visitor
  to `/login?message=login-required`, so the live picker UI wasn't reachable
  this session — verified by code review and a clean `npm run check` only).
- **v2.12.46 G1 (14 Dec)** — Removed the old weekend-by-weekend poll
  create/vote pages per I1's answer (only the Yearly Calendar is used now).
  Built in worktree `wt-remove-weekly-polls`, branch
  `feat/remove-weekly-polls`. Reviewed (full diff read file-by-file against
  the correct merge-base, independent `npm run check`, independent
  reference-sweep grep, live-verified `/games/poll` and both deleted routes'
  404s) and merged into `main` by the main session. Deleted
  `/games/poll/new` (+ its admin layout gate) and `/games/poll/[id]` — about
  1,100 lines. In `src/lib/polls.ts` only two helpers turned out to be truly
  dead (`weekendDays`, `isFirstOrLastWeekend`) — everything else on the
  backlog's "likely removal" list (`fridayOf`, `firstFridayOfMonth`/
  `lastFridayOfMonth`, `upcomingFirstAndLastWeekends`,
  `nextMonthlyBoundaryPair`, `currentOrNextBoundaryPair`) turned out to still
  be load-bearing for the Yearly Calendar itself (the Monday reminder's
  "soonest upcoming weekend" lookup, and the calendar's own "upcoming
  weekend leader" banner) — kept, after checking each call site rather than
  assuming the backlog's guess was right. Same carefulness paid off on
  `rsvp-reminders.ts`, flagged as risky because of its brand-new New-Year
  test coverage from this same day's H6 work — confirmed it's Yearly
  Calendar code (looks up the "Yearly Calendar"-tagged poll specifically),
  not old-poll code, so left untouched. Trimmed `poll-housekeeping`'s cron:
  deleted `runHousekeeping`, the old per-weekend verdict pass (it already
  skipped the Yearly Calendar poll, so nothing else in that route changed).
  Admin "Poll" card (`AdminHomeCards.tsx`) no longer says "No open poll" —
  now reads the same next-date/yes-count tile the WhatsApp poster uses
  (`fetchPollTiles`) instead of querying the old `polls` table directly;
  the Admin tools grid's "New Poll" shortcut is gone. No table/column
  dropped — `create_polls.sql` got a `-- STATUS UPDATE` note (tables still
  fully in use by the calendar; `parent_poll_id` is the one now-unused
  column). `npm run check` green; live-verified `/games/poll` still renders
  with no console/server errors, and both deleted routes now 404 cleanly.
- **v2.12.7 A4** — Full backup export (admin). Migration not applied.
- **v2.12.8 F1** — Turn on game alerts (push notification toggle card on Home).
  (The backlog checkbox for F1 was never ticked when this shipped — fixed
  now, along with a real gap found while re-checking it fresh in a dedicated
  worktree: **v2.12.34** — the admin "Alerts on: X of Y players" count only
  looked at `web_push_subscriptions` (website/home-screen), missing
  `push_tokens` (the native Expo app) — a real separate registry, confirmed
  by checking `src/lib/push.ts` vs `src/lib/web-push.ts` and the existing
  `reachablePushUserIds()` helper in `push-sends.ts` that F2's Tonight card
  already uses for the same "reachable by push" concept. Now reuses that
  helper, so an app-only player counts as "on". Everything else asked for in
  F1 — the Home nudge card's dismiss/cooldown behaviour, the `needs-install`
  copy linking to `/install` instead of attempting a doomed permission
  prompt, the signed-in-only gating via `myPlayerName` — was already correct
  on review, so left untouched.)
- **v2.12.9 E1** — Bigger, safer settle-up buttons.
- **v2.12.10 F3** — WhatsApp chase message (settlement reminder text).
- **v2.12.11 E4** — "You owe/You're owed £X" balance chip on Home.
- **v2.12.12 E9** — Live table redesigned for phones: timer/log collapse into
  a toggle strip below `xl`, sticky bottom bar (In/Out totals + End Game +
  MobileActionBar), roster-header "More" menu (seats/chips/add player/cast),
  cashed-out players collapse to a one-line row, rebuy chip presets now
  derived from the night's actual buy-in.
- **v2.12.13 E2** — End Game now shows a confirm sheet ("End the game? 6
  players · pot £120.00") before finalizing; `calculateResults`'s old
  finalize tail was extracted into `finalizeGame()`, called only from the
  dialog.
- **v2.12.14 F5** — Admin gets a push alert if a scheduled job (auto-confirm,
  settlement reminders, weekly backup) fails; new "Scheduled Jobs" card on
  Admin shows last-run status. Migration not applied.
- **v2.12.15 B9** — Guards against a second/abandoned live game: a "Join live
  game" banner on Games (mirrors Home's), "Start New Game" asks first when
  one's already live, new admin "Leftover Live Games" page to discard
  crashed/abandoned tables.
- **v2.12.16 E6** — Crash page no longer prints the raw DB error to players;
  the voting calendar now anchors "today" to UK time instead of the device's
  own clock (was wrong near timezone/New-Year boundaries for anyone abroad).
  Checked the "Games/Players show 'No sessions found' on a failed load"
  sub-issue specifically — traced the whole data path and confirmed it was
  already correct (a failed load throws into `error.tsx`, never reaches that
  empty-state text) — no change needed there.
- **v2.12.17 B10** — Every finished game now keeps its rebuy/bust/undo log;
  read-only "Rebuy & bust log" card on the game history page. Migration not
  applied. `saveFinalizedGame` saves it best-effort, after the real
  money-critical save, never blocking or failing it. The "Most rebuys" award
  (`src/lib/awards.ts`) still estimates from final buy-in totals, not from
  this log — flagged as an easy follow-up once the migration's applied and
  there's real history, deliberately not touched this round.
- **v2.12.18 B6** — Replaced the silent "Auto-Balance" chip-mismatch toast
  with a "Who's wrong?" sheet: lists every player's buy-in vs. cash-out so
  the host can find and fix the real typo/missed rebuy; the even-split
  rescale is kept only as a de-emphasized last resort, with the result shown
  before it's applied. The rescale math itself (`rescaleEvenlyPence` in the
  new `ChipMismatchSheet.tsx`) is verified byte-for-byte identical to what it
  replaced — moved, not rewritten.
- **v2.12.19 E3** — Bust/rebuy/reset Undo moved to a bottom-anchored banner
  near the thumb (8-10s, not sonner's global top toaster — that's shared
  site-wide, so this is a page-local banner instead), the sync-status pill
  (Offline/On device/etc.) is now tappable to show its explanation (phones
  have no hover for the old `title` tooltip), settings/reset icons are
  bigger (`w-11 h-11`, matching the app's existing tap-target convention),
  and Reset now has its own Undo (one level, restores the exact time-left
  and running state).
- **v2.12.20 C2** — Admin can now cancel an already-confirmed game night
  (long-press the calendar day → "Cancel this game night"), with an
  optional "Game's off" alert. Turned out "confirmed" is recorded in TWO
  independent places — a `push_sends` row (what the calendar page,
  `calendar.ics` and the day-of "Poker tonight" reminder actually read) and,
  separately, `polls.status`/`confirmed_option_id` (only reachable via the
  auto-confirm cron on a one-off weekend poll, never via the calendar's own
  "Confirm this date" button) — the new `cancelDate()` in `game-confirm.ts`
  undoes both, and fails if neither is actually confirmed. No migration
  needed (reuses the existing `'cancelled'` enum value and the existing
  `releasePushSend` helper).
- **v2.12.21 C6 (scoped down)** — The offline page now offers a direct
  "Resume live game" button, and retries more aggressively (a real 5s
  network probe alongside the existing `online`-event listener, since that
  event alone can be unreliable on weak signal). The button deliberately
  does NOT reuse `live-game-store.ts`'s sessionStorage-based id — a full
  PWA relaunch (the backlog's actual scenario: iPhone closes the
  home-screen app) likely loses sessionStorage, so a separate
  `localStorage`-backed mirror (`src/lib/offline-resume.ts`) was added
  alongside it, written/cleared at the same two existing call sites
  (`NavBar.tsx`, `LiveGameBoard.tsx`'s finalize paths) without touching
  `live-game-store.ts` itself. **Deliberately NOT attempted**: the
  backlog's "better still" idea — actually caching the live-table route's
  HTML/JS shell in the service worker so it renders fully offline, not
  just shows a "come back online" screen. That's a much bigger,
  higher-risk change to `public/sw.js` (untouched this round) and probably
  deserves Toby's input given its blast radius, rather than being done
  autonomously.
- **v2.12.22 F2** — The admin Home page's "Game" card now recognizes a
  confirmed game day: it shows tonight's time, "N in / N haven't
  answered", an avatar row of who's in, and a "Start game with these
  players" button that deep-links to Create Game with those names already
  ticked (`?players=<name>&players=<name>…`, read once on mount and
  reconciled against the player picker as it finishes loading). No stored
  venue to show — `poll_options` has none; venue is a client-only
  preference set at Create Game time — so the card doesn't claim one.
  Worth knowing: the "in" avatar row/pre-fill is narrowed to players
  reachable by push (same helper the real reminder sender uses), so a
  "yes" RSVP with no push subscription counts toward the "N in" number but
  won't show an avatar or get pre-ticked — a pre-existing trade-off in
  `selectGameDayGroups`, not something new here.
- **v2.12.23 D5** — Home used to resolve "who's signed in" four separate
  times (the next-game hero, the balance chip, the stats-strip name
  lookup, and the admin ledger tile), each with its own auth-change
  subscription, so the personal bits could pop in staggered. They now
  share one resolve via a new `SignedInUserContext`
  (`src/components/home/SignedInUserContext.tsx`), wrapped around
  `Dashboard`'s content. No visible behaviour change intended — purely
  fewer redundant lookups and subscriptions. `NavBar.tsx` deliberately
  left alone (different lifecycle, already had its own dedup fix).
- **v2.12.24 B5 (part 1 of 2 — the correctness half)** — Found a real,
  not-yet-fixed race: `live_games` autosave already has good pre-write
  conflict detection (`fetchLiveGameMeta` + `detectConflict`, comparing
  device/timestamp before writing), but the probe and the actual write are
  two separate round trips, so another device's save can still land in
  that gap and get silently overwritten by a blind `upsert` — the exact
  "phone A's screen-lock save wipes phone B's rebuy" scenario in the
  backlog. Fix: `supabase/migrations/20261213_live_games_cas.sql` adds a
  `version` column and a `save_live_game_cas` Postgres function that
  checks-and-writes atomically in one transaction (row-locked), and
  `LiveGameSyncController` now calls it instead of a blind upsert, with a
  `remoteVersion` field tracked in parallel to the existing `remoteMs`. A
  rejected write (someone else saved since) surfaces through the exact
  same "conflict" prompt that already exists — no new UI. **Inert until
  the migration is applied**: every read/write path falls back to today's
  exact behaviour when the column/function is missing (same
  PGRST202/42883/42703 patterns `save_game_rpc.sql` and the
  `chip_discrepancy_pence` column already established). I wrote the
  migration myself rather than delegating it, given the stakes (it's the
  most financially-sensitive code path in the app), and reviewed the app
  wiring unusually carefully before merging.
  - **Part 2, NOT done**: the backlog's other half — making the "Load
    latest / Keep mine" prompt list per-player differences instead of an
    all-or-nothing choice — is a separate, lower-risk UI enhancement,
    deliberately deferred so it didn't add risk to the correctness fix.
  - **Known, accepted gap this doesn't close**: `flushOnExit` (the
    page-hidden/unload keepalive save) still skips the conflict probe
    entirely and still does a blind write — reworking that path's
    `sendBeacon`-style keepalive to use the new RPC is bigger and riskier
    than this round should attempt. The ordinary debounced autosave (the
    overwhelmingly common case) is what's fixed.
  - **Genuinely untested**: two real devices racing a save on an applied
    migration. Reviewed by reading the Postgres function and the
    controller's logic very carefully, and by `npm run check`, but the
    actual end-to-end scenario can't be exercised without applying the
    migration and trying it with two phones.
- **v2.12.25 — Toby's WhatsApp-reminder nudge, every Monday (directly
  requested, not from the backlog doc)**: on the same Monday the app pushes
  players "pick your days", Toby now also gets his own admin push, "Post
  the voting reminder on WhatsApp" — since some players only ever see the
  WhatsApp group, not the app. Reuses `alertAdmins()` (built for F5) and
  fires even if every reachable app user already answered, with its own
  `push_sends` idempotency key (`whatsapp-reminder-nudge`). First cut tied
  this to the existing "4 days before the Friday" cadence; Toby then asked
  for literally every Monday ("gives plenty of time... to decide during the
  week"), so `sendGameWeekendReminders` (`src/lib/rsvp-reminders.ts`) was
  reworked to find the soonest upcoming first/last weekend via
  `upcomingFirstAndLastWeekends()` regardless of distance, and both the
  player push and the WhatsApp nudge are now keyed by `(today, weekend)`
  instead of just `weekend`, so they repeat every Monday until that
  weekend is confirmed (then nothing, since there's nothing left to decide).
- **v2.12.26 F4** — One-tap RSVP link for iPhones/WhatsApp. New
  `/rsvp/[token]` page (reuses the existing signed `rsvp-action-token.ts`
  and `/api/rsvp/quick` — no new verify/write logic), no log-in needed, big
  In/Out buttons, works pasted straight into WhatsApp. `web-push.ts`'s
  per-user payload now points `url` at this page for any message carrying
  `rsvp` (iPhone ignores notification action buttons and just opens `url`
  on tap); the native/Expo sender (`push.ts`) and non-rsvp web-push
  messages are untouched. Live-verified against the real production
  Supabase data (question state, invalid-token and date-passed expired
  states); the success/confirmed-state render after an actual write was
  not exercised against production (would need a disposable test poll —
  ask first), but it's the same component logic with `ok:true` instead of
  the error branch, and type-checks/builds fine.
- **v2.12.27 A3 ("S (alert)" scope only, not the "M (approval step)"
  scope — I6 already answered "just alert, no approval gate")**: new
  `POST /api/signup/check-existing-player`, called fire-and-forget right
  after signup and right after login (covers both the immediate-session
  case and the email-confirmation-required case). Reads the CALLER'S OWN
  session (never a client-supplied name) and its locked `player_name`,
  checks `game_players` for a case-insensitive match, and calls the
  existing `alertAdmins()` (built for F5) if the name already has game
  history. Idempotent per user (`push_sends` "player-claim-alert") since
  `player_name` can never change after signup — a later login just
  short-circuits. **Not live-tested end-to-end**: that would mean either
  creating a real account against production or risking a real push to
  Toby's phone, both of which need his go-ahead first; verified by code
  review against the already-exercised `admin-alert.ts`/`push-sends.ts`
  patterns and `npm run check`. The backlog item's other half — the
  Players page's "Verified" badge, which currently means only "has an
  account", not "is who they say they are" — was deliberately left
  untouched; worth a separate look if Toby still wants that reworded.
- **v2.12.28 B3 (quick-step scope only — the full fix needs a DB column,
  held for a DB-change go-ahead)**: the Edit Game modal
  (`HistoryActions.tsx`) now warns when anyone on the roster already has a
  payment tick or a pending claim, since changing their buy-in/cash-out
  doesn't touch either one. Separately, confirming a payment claim
  (`PATCH /api/payments/claims/[id]`) now recomputes the ledger right
  before confirming and refuses (409, surfaced as a toast) if the
  claimed amount no longer matches what's actually owed — reusing the
  same `computeLedger`/`fetchSettledPlayers` call the claim-submit route
  already makes. **Not live-tested**: both paths are admin-only on
  production data, so exercising them means signing in as the real admin
  account; verified by code review and `npm run check` only.
- **v2.12.29 B5 (part 2 of 2 — closes out B5)**: the "Load latest / Keep
  mine" conflict prompt (`LiveGameBootstrap.tsx`) now lists per-player
  buy-in/cash-out differences instead of a bare "something changed".
  `LiveSyncConflict` gained `remoteState` — free on the CAS-rejection path
  (the RPC already returns the full row), one extra best-effort fetch on
  the other two conflict sites (pre-write probe, visibility-regain check),
  only once a conflict is already known, never on the normal save path.
  New `live-game-diff.ts` (`summarizeLiveGameDiff`, unit-tested) does the
  actual comparison. **Not exercised live**: reproducing a real two-device
  race needs two real devices or a real admin session; verified by the new
  unit tests and `npm run check`.
- **v2.12.30 E11**: signup's success-with-immediate-session branch now
  lands on `/account` instead of `/`, so a brand-new user actually sees
  `WelcomeCard` (confirmed it already reads sensibly for a zero-games
  account — no changes needed there). Both "already taken" messages
  (the pre-check and the race-condition branch) now say to ask Toby if
  it's really you. New `src/lib/name-similarity.ts`
  (`findNearMissName`, unit-tested, Levenshtein ≤1, skips names under 4
  chars to avoid false positives like "Kai"/"Jai") drives a dismissible,
  never-blocking "Did you mean 'Toby'?" nudge, suppressed whenever
  there's already an exact match elsewhere. Both signup and login got a
  password show/hide eye toggle; the signup name field's `autoComplete`
  changed from `"username"` to `"off"` so phones stop suggesting a saved
  email there. Verified live in the browser (typed near-miss/exact names,
  toggled both eye icons) without completing a real signup against
  production.
- **v2.12.31 E5 (quick-pass scope only — "start with the money screens,
  the games list and the live table", not the whole-site M-sized pass)**:
  brightened and resized the small/faint text that actually carries
  information across those three areas — buy-in/cash-out/food labels and
  the zero-sum warning in the Edit Game modal, the ledger/payment-claim
  labels, the games list's session/pot/winner labels, and the live
  table's money labels, pending-net figure, player count and End Game
  button — all raised to a 12px floor and a readable grey (left pure
  decoration and already-fine text alone; see the commit for the
  specifics left alone on purpose). Visually verified in the browser at
  both the games list and a scratch (never-saved) live table, desktop and
  mobile.
- **v2.12.32 E7 (Should-tier scope only — form labels, not the Nice-tier
  chart descriptions/reduce-motion/keyboard player-picker)**: every
  `<label>` across the site that wasn't programmatically tied to its
  input (missing `htmlFor`/`id`, or a visual-only `<span>` standing in
  for a label) now is — signup, login, forgot/reset password, account,
  create-game, new-poll, new-player, the alias-merge admin form, the
  avatar zoom slider, and the game-history Edit Game modal. The live
  table's three per-player money boxes (buy-in, food, cash out), and the
  history editor's per-row equivalents, got an `aria-label` naming the
  player (e.g. "Buy-in for Toby") instead of three unnamed "buy-in"
  fields with no player context — used `aria-label` rather than a linked
  `<label htmlFor>` there specifically because the visual label is one
  `<span>` shared across every roster row, so a real per-row linked label
  would need unique ids threaded through the loop for no visual gain.
  **Verified two ways**: for everything reachable without signing in
  (signup, login, create-game, new-poll) via the browser's accessibility
  tree plus a live click-test (clicked a label's text, confirmed focus
  actually moved to its input) — not just markup inspection. For
  anything that needs a real account (account page, the history editor)
  or that autosaves straight to the production `live_games` table on
  first render with no safe no-write preview path (the live table),
  verified by code review only, not the browser — both for the same
  reason: no path to it that doesn't touch real production data or the
  real admin account.
- **v2.12.33 E1**: checked every settle-up control the backlog named
  ("I've paid", Revolut/Monzo/PayPal, Confirm, Reject, Mark Paid) against
  current code rather than the backlog's possibly-stale checkbox, and
  found it was already shipped in the 12 Dec session (v2.12.9, "Bigger,
  safer settle-up buttons") — the checkbox was simply never ticked, same
  stale-checkbox pattern F1 below also hit. Confirm/Mark Paid/I've paid
  are already `min-h-10`/`min-h-11` (~1cm), Reject
  (`PaymentClaimControl.tsx`) is already a separate,
  de-emphasized plain-text link well clear of Confirm — not a
  same-weight twin button a mis-tap could land on — and confirming a
  payment already pops a 7-second "Undo" toast. The one real gap: the
  Revolut/Monzo/PayPal "Pay" buttons (`AccountBalance.tsx` and
  `GameHistoryDetails.tsx`, two render sites, same pattern) were
  `text-[11px]`, one notch under the readable floor — bumped to
  `text-xs`. Small enough to verify by code review; not visually
  screenshotted.
- **v2.12.35 D3 (font half — the photo-shrink half shipped 12 Dec,
  v2.12.3)**: the OG link-preview cards and share posters fetched their
  fonts (Geist + Geist Mono, 6 weights total across `og.tsx` and
  `poll-poster-ui.tsx`) from Google at request time, cached only
  per-server-instance — so every cold start paid a Google round trip.
  Vendored the exact weights actually used as local TTF files
  (`src/lib/fonts/`, extracted from the official `geist` npm package,
  OFL-1.1 licensed, `LICENSE-geist.txt` included) and added
  `loadLocalFonts()` (`src/lib/local-fonts.ts`, unit-tested) to read them
  from disk via the documented `next/og` local-font pattern
  (`fs.readFile(path.join(process.cwd(), ...))`, which Next's build
  traces into the server bundle). `google-fonts.ts`/its test were deleted
  — nothing else referenced them once both call sites switched over.
  **Verified live, not just by code review**: built and ran the actual
  production server, fetched `/opengraph-image`, `/api/share/poll-poster`
  and `/api/share/poll`, confirmed 200s with no font-fallback warning in
  the server log, and visually inspected both images — every weight
  (Regular, SemiBold, Black, UltraBlack, Mono Medium/Bold) renders
  correctly, not just the bundled default.
- **v2.12.36 E6**: checked each of the backlog's three sub-issues against
  current code rather than assuming all were open. Games/Players "No
  sessions found" on a bad connection: confirmed a non-issue — neither
  page catches its own load error, so a real failure already throws into
  the root `error.tsx` crash page, never reaching that empty-state text.
  Calendar "wrong year abroad": already fixed separately (UK-time
  `todayUk()`). The one real gap — the calendar silently treating a failed
  load as "no calendar"/zero votes — fixed: added a `loadFailed` state
  (`PollsCalendarClient.tsx`) showing the existing "Couldn't load, tap to
  retry" notice (`LoadErrorNotice`, already used elsewhere) instead of the
  empty state. Added `src/app/global-error.tsx`, Next's root-layout crash
  boundary (which plain `error.tsx` can't catch), so a whole-app crash
  shows the friendly "Hand Misdealt" page instead of a blank screen or raw
  stack trace. Account's "run the Phase A migration" message (shown to any
  player, not just Toby, if payment columns are somehow missing) is now
  "tell Toby if it keeps happening", with the real reason only logged to
  the console. Verified live in the browser that the calendar's normal
  render still works; the retry-notice path and the new crash page were
  checked by code review and a passing production build only — simulating
  a real network failure or root-layout crash safely in a running instance
  wasn't practical, noted honestly rather than claimed as browser-tested.
- **v2.12.43 F9 (one of three banter-extra sub-picks)**: a "Hall of Records"
  section on the Stats page — Biggest Pot, Longest Game (parsed from the
  stored duration label via a newly-exported `parseDurationMinutes` in
  `src/lib/format.ts`), and Biggest Single-Night Win (best single-session
  `cashOut - buyIn` across every game/player, not a lifetime total), each
  linking to that session. The other two F9 sub-picks (a rivalry share
  picture, "story of the night" lines) are still open. Verified live on
  desktop and mobile.
- **v2.12.42 H7**: trimmed the 17-step `docs/game-night-checklist.md` down
  to a 6-item "Pre-game check" fold-out card on Admin → Test Games
  (`src/components/admin/PreGameCheck.tsx`, collapsed by default, local
  `useState` checkboxes, no persistence needed). Kept the full 17-step doc
  as-is for post-deploy feature QA (a different job — verifying everything
  that shipped recently still works, vs. a quick night-of sanity check) and
  added a pointer to the new card at its top. Verified: `npm run check`
  green; confirmed live that the server-side admin redirect still fires for
  a signed-out visitor hitting `/admin/test-games` (same check as G4) —
  couldn't verify the card's own rendering as admin without signing in as
  Toby, which this session doesn't do.
- **v2.12.41 H4**: renamed `src/middleware.ts` → `src/proxy.ts` and its
  `middleware()` export → `proxy()`, per Next 16's own docs (`middleware` is
  deprecated since v16.0.0). Matcher/config untouched. Verified live: a built
  production server still sets the `pt_visitor_id` cookie, confirming the
  renamed file still runs on every request.
- **v2.12.40 E10**: reworked calendar voting (`PollsCalendarClient.tsx`,
  built in its own worktree, `wt-calendar-voting`/`feat/calendar-voting-rework`
  — the subagent hit a 5-hour API rate limit right after committing, before
  it could update these docs itself; reviewed by the main session (full diff
  read, independent `npm run check`, live-verified on desktop and mobile
  viewports including the vote sheet and "show more months") and merged into
  `main`). Tapping a day now opens a sheet with a Yes/Maybe/No picker (same
  buttons/colours as Home's `NextGameCard` RSVP row), the full who's-in/maybe/out list with
  avatars, and the admin Confirm/Cancel actions — replacing both "a tap only
  ever means yes" and the hidden long-press gesture that used to be the only
  way to see who'd voted, since one sheet fixes both at once. Voting shows a
  6-second "Undo" toast, the same pattern as `PaymentClaimControl.tsx`/
  `LiveGameBoard.tsx`'s `showUndoBanner`. A small legend above the calendar
  now explains the day colours (green/yellow/red/grey); bank holidays moved
  to a small star icon so they don't double up with the vote colours. Only
  the next 3 months show by default, with a "Show the next 3 months too"
  button to reach the rest of the rolling 6-month window (a `?date=` link
  still auto-expands to whichever month it needs). Every day cell has a full
  `aria-label` (e.g. "Friday, 18 December 2026, you're in") instead of a
  bare day number. `npm run check` green.
- **v2.12.37 E8**: the bottom tab bar's mobile "Home" tab renamed to
  "Dashboard" (matching everywhere else); Leaderboards now shows a small
  "LEADERBOARDS" eyebrow above the active category name, since the word
  "Leaderboards" previously appeared nowhere on the page itself; "What's
  New"/"Changelog" unified to "What's New" everywhere (nav, page heading,
  tab title); Account's "Member Since" date switched from US to UK format;
  "rebuyed" (live game activity log) → "rebought"; "sess" (Leaderboards
  podium cards) → "games"; "Total Volume"/"Volume Breakdown" → "Total
  Pot"/"Pot Breakdown", reusing the app's existing "Biggest Pot"
  vocabulary instead of trading jargon. Checked the "category bar slides
  behind the top bar" sub-issue on a real mobile viewport — confirmed
  already correct, no change needed. All verified live on mobile and
  desktop after tracking down a stale-prerendered-HTML issue in my own
  test server (fixed with a clean `.next` rebuild — not a shipped-code
  bug, just my own verification environment).
- **v2.12.39 G4** — Admin page/Site Activity tidy-up, built in worktree
  `wt-admin-tidy` on branch `feat/admin-tidy-site-activity`, reviewed
  (independent `npm run check`, redirect-on-signed-out confirmed live) and
  merged into `main`. Checked all four backlog sub-points first: the Admin page's
  tool grouping and the fake-visit path/length check were already done
  before this round, so left alone. Built the two real gaps: a new weekly
  `/api/cron/visit-cleanup` cron (Sundays 03:00 UTC) deletes `site_visits`
  rows older than 6 months; `/api/track-visit` now also rejects paths with
  HTML/control/traversal characters and paths whose first segment isn't a
  real top-level route (small named allowlist in the route file). Site
  Activity (`/admin/visits`) is rebuilt around "last seen per person" +
  a 30-day-stale flag + "alerts on", reusing the admin home's
  `reachablePushUserIds()`-based alerts logic via a new shared
  `src/lib/admin-alerts-status.ts` helper (also now used by
  `AdminHomeCards.tsx`'s `AlertsSection`, replacing its own copy of the
  same query) instead of duplicating it; the old raw per-visit/per-device
  list is kept as a collapsed "Raw visit log" section, closed by default.
  `npm run check` green.

- **v2.12.38 F6** — Next-game card shows who's in, plus a calendar button.
  Built in worktree `wt-next-game-calendar`, reviewed (diff read file-by-file,
  independent `npm run check`, visually confirmed the calendar link live) and
  merged into `main`.
  Home's next-game hero (`HomeHero.tsx`) and the Me tab's next-game card
  (`MeDashboard.tsx`'s `NextGameCard`) both grew an overlapping yes-voters
  avatar stack — reusing the exact `-space-x-*`/`border-2 border-[#0E1117]`
  face-stack pattern the admin "Tonight" card already uses (F2's
  `AdminHomeCards.tsx`), not a new visual pattern. Added a new "Add to my
  calendar" link in both places pointing straight at the existing
  `/api/calendar.ics` feed — read the route first and confirmed it's public
  (no token or session check), so the link needed no query params or auth
  wiring, just a plain `<a href="/api/calendar.ics" target="_blank">`. New
  shared `fetchVotersWithAvatars()` helper (`src/lib/player-avatars.ts`)
  resolves `rsvps.user_id` → name + avatar via `user_directory` + the
  `players` avatar map, used by both cards. Built in a worktree
  (`wt-next-game-calendar`, branch `feat/next-game-calendar-faces`), not yet
  merged into local `main` — deliberately didn't touch
  `PollsCalendarClient.tsx` or anything under `src/app/games/poll/` since
  another engineer was working there in a separate worktree at the same time.

- **H6 (test-only, no version bump — not player-facing, so no changelog
  entry)** — added the automatic checks the backlog item asked for, built in
  worktree `wt-date-link-tests` on branch `feat/date-link-tests`. Checked
  `seasons.test.ts`/`auto-confirm.test.ts` first — they already covered
  seasons/sorting and the auto-confirm rule — then added tests for the five
  files that had none: `rsvp-action-token.test.ts` and `tv-token.test.ts`
  (new — round trip, tampering, malformed input, and for the RSVP token,
  expiry including the 31 Dec→1 Jan boundary and the 8-day cap), one addition
  to `seasons.test.ts` (a game starting 31 Dec 23:30 GMT correctly lands in
  the old year, not the new one), `game-day-reminders.test.ts` (new — the
  daily "game-day" dedup key across the year rollover, recipient grouping,
  duplicate-claim/release handling), `rsvp-reminders.test.ts` (new — the
  Monday-only gate, already-confirmed-weekend skip, and the priority case:
  the group's last weekend of Dec 2027 spans New Year, and the yearly-poll
  lookup correctly queries both years and merges their options), and
  `game-confirm.test.ts` (new — `namesPreview`, `confirmDate`'s guards/
  idempotency/dry-run/happy path, `cancelDate`'s two-places-undone logic).
  No bugs found — coverage only, no behaviour changes. `npm run check` green.

Also done today, pure housekeeping (direct edits, no worktree needed — these
turned out to be **mostly already done** by earlier work, not new today):
- **H1** — migration STATUS headers: 33/34 already had one; added the missing
  prefix to `save_game_rpc.sql`'s existing note.
- **H2** — wrote the "public player list is an accepted exception, not a
  leak" decision into this file's Privacy section (it wasn't written down
  anywhere before, even though the reasoning already existed in code/comments).
- **H3** — README/AUTH_SETUP.md/Firebase gitignore were already fine; added
  the one real gap, a required Node version (`package.json` `engines` +
  `.nvmrc`, matching `.github/workflows/checks.yml`'s `node-version: 22`).
- **F10 (the "check" half only)** — read through `seasons.ts`, the
  London-anchored date parsing, and every page that computes "current
  season" or lists selectable years. Nothing hardcodes 2026; it should
  move into 2027 with no code changes. The quarterly "season wrap" alert
  (F10's other half) is separate work, **now built as v2.12.52 — see "Built
  14 Dec, NOT yet merged into local `main`" below.**

## Parked, explicitly, this session

- **Cast-to-TV UI rework** — investigated at length early in this session,
  then Toby said "park this for now." Don't resume without him raising it
  again. (Separately, the 12 Dec session's note that casting itself was an
  Android "Nearby devices" permission issue, not a code bug, still stands —
  this is about the QR-code sheet's UI being confusing, a different angle.)
- **A5 (reset-password misuse)** — the code-side fix already shipped in
  v2.12.0 (live). What's left is two Supabase Auth **dashboard** settings
  ("Secure password change", 8-character minimum) that only Toby can/should
  toggle — not something to build or do autonomously. Left alone on purpose.

## Not yet started (rough priority order from the backlog doc)

Should-tier: all resolved now. B3's full fix shipped as v2.12.53 (see above
— the quick-step scope had already shipped). E5's whole-site pass shipped
as v2.12.52 (see above — the quick-pass scope had already shipped). F10 is
fully resolved too — both the "check" half (done earlier, see above) and
the quarterly season-wrap alert, built as v2.12.54 (see "Built 14 Dec, NOT
yet merged into local `main`" above).

(E5, both tiers, shipped — quick-pass as v2.12.31, whole-site M-pass as
v2.12.52, see "Built 14 Dec, NOT yet merged into local `main`" above.)

(E7, both tiers, shipped — Should-tier form labels as v2.12.32, Nice-tier
remainder as v2.12.47, see above.)

Nice-tier: all shipped or resolved now except G2-G3 and H5. C7 shipped (see
above); D3 and D4's chart half shipped, see v2.12.35 and v2.12.3 — D4's
animation half investigated 14 Dec and closed as not worth building, see
"Investigated 14 Dec" above for the real numbers; F8 shipped, see v2.12.49
above; F9's all three sub-picks now shipped — Hall of Records as v2.12.43,
the rivalry share picture and "story of the night" as v2.12.51 (the latter
needs B10's migration applied before it shows anything), F6 as v2.12.38,
F7 as v2.12.45; F10's wrap half shipped as v2.12.52 (see "Built 14 Dec, NOT
yet merged into local `main`" below). Still open: G2-G3 (G1, G4 and G5
shipped, see v2.12.46, v2.12.39 and v2.12.44 above), H5 (H4 shipped, see
v2.12.41; H6 and H7 shipped too, see above).

(E10, Should-tier, shipped — see v2.12.40 above.)

Toby-only questions nothing here can resolve: I4, I5, I7, I8, I12.

**Before trusting this list**: this session found the backlog doc itself
stale in several places (H1-H3 above, and E6's "lets 1p through" claim,
which was already false) — anyone picking the next item should verify its
premise against the actual code before building, not just trust the
checklist text.

## Rules still in force

Ask before every push to `origin/main`, every DB migration on production,
deleting data, sending a real push notification. Mix models across
worktrees to save usage. Changelog entry with every release. Show a mockup
before building anything visually new (this session built one for every
visually-facing item above via `claude-artifacts`).

## Watch out (still true, from the last handoff)

- `git worktree add -b <name> main` with no explicit destination path silently
  creates the worktree as a SUBDIRECTORY of the current repo — always give
  the full path: `git worktree add -b <name> "../wt-<name>" main`.
- `node_modules` is junctioned into each worktree via **PowerShell**
  (`cmd /c mklink /J ...`) — Bash's own `mklink` syntax doesn't work here.
- `src/lib/changelog.ts`'s top-of-array entry is the one near-guaranteed
  merge conflict: every worktree branches from an earlier `main` and
  independently claims "the next version number." Expect it, resolve by
  keeping both entries as separate versions (renumber the one being merged
  upward, highest version first), re-run `npm run check` after resolving.
- The `save_game` Postgres function must be replaced *whole* (`create or
  replace`) — no way to add one column without pasting the entire existing
  body back in. This session deliberately avoided touching it at all (B10's
  event log is a separate best-effort insert, not an RPC change) rather than
  risk an untested blind edit to it.
