# Bugs and code quality review (BUG)

Summary: 1 high, 11 medium, 11 low, 3 nice-to-have findings (26 in total). Most of the code is careful (idempotency ledger for pushes, wall-clock blind timer, optimistic-vote overlay, London-time date parsing).
The real problems are in the scheduled "auto" behaviour (it can confirm two nights in one weekend, with no way to undo), in places where a failed read quietly shows old or partial data, and in name handling (renames, aliases, hyphens, capitals) that quietly breaks the link between a person and their history.
Checked and clean: no TODO/FIXME/HACK comments anywhere in src/; the ICU collation trap is avoided (the only `gte/lt` calls are on real `date`/`timestamptz` columns, and string refs use `like` via `paymentReminderRefLike`); live-spectator out-of-order handling and the blind-schedule catch-up logic read correctly.

Not run: no tests or builds (no node_modules). Next 16 specifics are marked "likely" where I could not confirm them.

---

### BUG-1 Auto-confirm can lock in several nights of the same weekend
- Severity: high
- Size: S
- Confidence: likely (logic confirmed in code; depends on how people vote)
- Where: src/lib/auto-confirm.ts:35-72 (`selectAutoConfirmDates`), used by src/app/api/cron/poll-housekeeping/route.ts:217-262
- Problem: The daily 08:00 cron confirms every calendar date in the next 7 days that has 4 or more "yes" votes, each date on its own. People normally vote "yes" on every night they could do (Friday and Saturday). So on the Monday, a weekend with 4+ yes on both nights gets BOTH nights confirmed: two "Game on" push blasts to the whole group, two confirmed dates on the calendar and in calendar.ics, and later two "Poker tonight" reminders. It also ignores a night Toby already confirmed by hand: if he locked in Saturday, Friday can still be auto-confirmed. The weekend reminder (`rsvp-reminders.ts`) already treats "this weekend has a confirmed date" as the unit, so the two features disagree. The unit tests (auto-confirm.test.ts) only cover one date at a time.
- Fix: Treat the weekend (Fri-Mon) as the unit. Skip a weekend that already has any confirmed date. When several dates qualify, confirm only the one with the most yes votes (ties: earliest, or Saturday). Add tests for "Fri and Sat both at quorum" and "Sat already confirmed".

### BUG-2 A confirmed date cannot be un-confirmed
- Severity: medium
- Size: M
- Confidence: confirmed
- Where: src/lib/game-confirm.ts (only ever inserts the push_sends row); nothing in src/app deletes a `game-confirmed` row; src/app/games/poll/PollsCalendarClient.tsx:313-345
- Problem: "Confirmed" is a permanent push_sends row. If the host is ill, the venue falls through, or BUG-1 locks in a wrong night, there is no button to cancel. The calendar keeps showing it as locked in, calendar.ics keeps publishing "Poker night (confirmed)" to everyone's phone, and the game-day cron sends "Poker tonight" at 08:00 on the day. The only fix is SQL in the Supabase dashboard, which Toby (not a developer) can't do.
- Fix: Add an admin "Cancel this game night" action: delete the `game-confirmed` row (service role) and the `game-day` row for that date, and optionally send a "Game off" push. Show it on the calendar day sheet for confirmed dates.

### BUG-3 A game that ends after midnight is dated the next day
- Severity: medium
- Size: S
- Confidence: confirmed
- Where: src/app/games/[id]/_live/LiveGameBoard.tsx:1094 (`playedAt: new Date()` at End Game); consumers: src/app/api/calendar.ics/route.ts (`playedDates`), src/lib/seasons.ts, recap, achievements ordering
- Problem: `playedAt` is the moment End Game is tapped, not when the game started. A 7:30pm Friday start that finishes at 00:40 is saved as Saturday. Knock-on effects: the Friday "confirmed" calendar entry is no longer matched to a played game, so calendar.ics shows both "Poker night (confirmed)" on Friday and a historical all-day event on Saturday; a game ending just after midnight on 1 January or 1 April lands in the next season/year; the recap and "game of the weekend" views use the wrong day. Toby can fix it by editing the date by hand, but only if he notices.
- Fix: Use the start event's timestamp (`events.find(e => e.type === "start").ts`, already available and used at line 425) for `playedAt`, falling back to now.

### BUG-4 Deleted games are still visible by link, share image and poster
- Severity: medium
- Size: S
- Confidence: confirmed
- Where: src/app/games/history/[id]/page.tsx:46 (`fetchSavedGame ?? getHistoricalGame`, no `deleted_games` check); src/lib/og-data.ts:22; src/app/api/share/game/[id]/route.tsx and game-poster/[id]; src/app/api/push/game-settled/route.ts:~58
- Problem: "Delete" only adds a row to `deleted_games`. Lists skip it, but opening /games/history/<id> directly (an old WhatsApp results link, a push notification, a bookmark), the share image and the poster all still show the game with names and nets. The game-settled push can also still be sent for a deleted game. If Toby deletes a game because it was entered wrongly, it stays publicly reachable.
- Fix: In the history page, og-data and the two share routes, check `fetchDeletedGameIds` and return `notFound()` (admins could still be allowed to see it with a "Deleted" banner). Have game-settled return 404 for deleted games.

### BUG-5 Renaming your account silently detaches you from your history
- Severity: medium
- Size: M
- Confidence: confirmed
- Where: src/app/account/page.tsx:179-235 (`handleSaveProfile`); history is keyed by name in game_players.player_name
- Problem: Anyone can change their player name on the Account page. Game rosters, the ledger, "you owe" reminders and the dashboard all match accounts to history by name (or admin-set alias). After a rename the person sees an empty dashboard, their balance disappears, they stop getting money-owed pushes, and nothing warns them. Only an admin adding an alias fixes it.
- Fix: Quick: show a warning before saving ("Your history is linked by name. Renaming will unlink it unless the host adds an alias") and/or auto-insert an alias (old name -> new name) for the renamed user via a small server route. Better: let only the host rename, or rename in `players`/`game_players` too.

### BUG-6 The admin "Merge / aliases" page doesn't actually merge anything in stats
- Severity: medium
- Size: M
- Confidence: confirmed
- Where: src/components/AliasForm.tsx (toast says `"x" will now render as "Y"`); src/app/admin/merge/page.tsx ("Collapse duplicate names ... so they roll up into one roster entry"); `fetchAliasMap` / `canonicalisePlayerName` in src/lib/aliases-db.ts are imported by nothing
- Problem: Aliases are only used to link an account to a roster name (push-sends.ts, payment-claims.ts, payouts page, account page). Leaderboards, stats, profiles, rivals, the ledger and the recap key players by lower-cased name only. Case variants merge by accident, but a typo ("Tobby") stays a separate player with a separate balance. The page tells Toby the opposite.
- Fix: Either apply the alias map once where games are assembled (`getEffectiveHistoricalGamesWith` / `loadSharedData`, add `player_aliases` to the shared-data cache and rewrite `player.name`) so every page agrees, or change the page copy to say what it really does.

### BUG-7 A failed read quietly shows old or partial data as if it were real
- Severity: medium
- Size: M
- Confidence: confirmed
- Where: src/lib/shared-data.ts:105-119 (falls back to the 6 hardcoded seed games, uncached); src/lib/games-db.ts:172-181 (`fetchSavedGames` returns `[]` on any error); src/lib/soft-delete-db.ts:28-37 (`fetchDeletedGameIds` returns an empty set on error); src/lib/game-store.ts:149-160 (browser caches the degraded result for the whole session)
- Problem: If Supabase hiccups, home/leaderboards/stats/profiles render with only the old seed games and no error banner, so lifetime profit and rankings look plausible but are wrong. On the phone, `fetchEffectiveGames` then caches that partial list for the rest of the session until a hard reload. If only the `deleted_games` read fails, deleted games come back. The settlement-reminders cron (route.ts:~140) uses the same swallowing reader, so a failed games read means newer unpaid games are invisible and nobody is nagged, with `ok: true` returned; a failed deleted-games read would remind people about deleted games.
- Fix: Use the throwing variants on the server paths (`fetchSavedGamesOrThrow`, a throwing deleted-ids reader) and let the cron report an error. In `fetchEffectiveGames`, don't cache a result built from a failed read. On pages, show a visible "Couldn't load the latest games, showing older data" strip when falling back.

### BUG-8 The Monday weekend reminder has no once-only guard
- Severity: medium
- Size: S
- Confidence: confirmed (the other three cron steps all claim a push_sends row; this one doesn't)
- Where: src/lib/rsvp-reminders.ts:60-188, called from poll-housekeeping/route.ts:277
- Problem: Auto-confirm, game-day and settlement reminders claim a push_sends row first, so a re-run does nothing. The weekend reminder doesn't. Vercel can deliver a cron event more than once, and the endpoint also accepts a manual GET/POST (and `dryRun` only covers auto-confirm), so a second run sends everybody the same "Poker weekend coming up" push again. It also nags people who already said "no" to every night (it only excludes "yes" voters). The route's own ordering note also relies on a "weekend confirmed" check that BUG-1 can defeat.
- Fix: `claimPushSend(sb, "vote-reminder"-style kind, fridayIso)` (add a `weekend-reminder` kind) before sending, release on total failure, as game-day does. Optionally also skip people who have answered "no" on every night.

### BUG-9 Push settings can say "On" when the server doesn't know about this phone
- Severity: medium
- Size: S-M
- Confidence: confirmed for the "On" status; likely for subscription rotation
- Where: src/components/NotificationSettings.tsx:213-228 (`refresh`), 236-264 (`turnOn`); public/sw.js (no `pushsubscriptionchange` handler)
- Problem: The status is worked out from the browser's own subscription. In `turnOn`, if the browser subscribes but the `register_web_push` call then fails (offline, session expired), the catch runs `refresh()`, which sees a live subscription and flips the toggle to "On" even though no row was saved, so that phone never gets a push. Nothing re-registers later either: opening the page never re-saves the subscription, and when a browser/OS rotates its push endpoint the service worker has no `pushsubscriptionchange` handler to re-subscribe. Pruning dead endpoints on 404/410 on the server side is done correctly, so these phones simply drop out silently.
- Fix: When status resolves to "on", call `register_web_push` again (idempotent) to self-heal, and show "On" only after it succeeds. Add a `pushsubscriptionchange` handler in sw.js that re-subscribes and POSTs the new subscription.

### BUG-10 Profile links break for names with a hyphen or capitals, and avatar upload can create a duplicate player
- Severity: medium
- Size: M
- Confidence: confirmed in code (names with `-`, `_` and capitals are allowed by `PLAYER_NAME_REGEX`)
- Where: src/app/profile/[player]/page.tsx:16 (`replace(/-/g," ")` + title-case); src/lib/registered-players.ts:79 (`profileSlug`); ProfileClient.tsx:272 (`upsert({ name: playerName ... }, { onConflict: "name" })`); about 14 copies of the inline slug expression (leaderboards, stats, players, recap, SeasonStandings, etc.)
- Problem: The slug turns spaces into dashes and the profile turns dashes back into spaces and title-cases the result. "Jo-Jo" becomes "Jo Jo" (no games found), "Mary Ann" and "Mary-Ann" collide, and "DJ" or "McTavish" shows as "Dj" / "Mctavish". Because the avatar upload writes `players.name` from that rebuilt name, uploading a picture on a profile for "DJ" upserts a second roster row "Dj" (the conflict check is case-sensitive) instead of updating "DJ", so the roster shows a duplicate and the picture doesn't appear in games.
- Fix: Resolve the display name from the data (find the game/roster name whose slug matches) instead of reversing the slug, and use that exact stored name for the avatar write. Use a lossless slug (e.g. `encodeURIComponent(name)`) or keep a `slug` column. Replace the inline copies with `profileSlug`.

### BUG-11 The live table can't be reopened when the connection is bad
- Severity: medium
- Size: M
- Confidence: likely
- Where: public/sw.js:162-176 (page navigations are network-first, nothing cached except `/offline`)
- Problem: If the host's home-screen app is killed by iOS and relaunched when game-night Wi-Fi is flaky, the navigation to /games/<id> fails and the service worker serves the "You're offline" page, even though the game state is on the device (sessionStorage) and in the cloud copy. The offline page has no link back to the live game. A reload mid-game with weak signal is exactly when this bites. (sessionStorage is also cleared when iOS discards the PWA, so the cloud copy is the only recovery and it needs a connection to load.)
- Fix: At minimum, make the offline page show a "Resume live game" link when `liveGameId` exists and a retry loop that reloads when the connection returns. Better: cache the /games/[id] shell (stale-while-revalidate for that one route family) so the board can boot from local state.

### BUG-12 Saving a game replaces its players in separate steps, so a failure can leave a game with no players
- Severity: medium
- Size: M
- Confidence: confirmed (low likelihood)
- Where: src/lib/games-db.ts:93-141 (`saveFinalizedGame`) and 270-318 (`updateGameAndPlayers`): upsert game, delete all players, insert players, as three calls
- Problem: If the connection drops, the session expires, or RLS rejects between the delete and the insert, the game is left with zero players (total pot still set), so its balances vanish from the ledger and leaderboards until someone retries. The End Game path keeps the live snapshot so a retry works, but the History edit modal only shows an error toast, and an admin who closes it leaves the game broken. Also `End Game` has no busy/disabled state (LiveGameBoard.tsx:1591), so a double tap runs two saves at once; the unique index stops duplicate rows but the loser shows a "Couldn't save" toast and calls `sync.resume()` which can re-create the live row.
- Fix: Do the replace in one database function (an `rpc` that runs in a single transaction), or insert the new rows first and delete the old ones by id afterwards. Disable the End Game button while saving.

### BUG-13 Calendar set-up can't be repaired if the bank-holiday feed or a chunk fails
- Severity: low
- Size: S
- Confidence: confirmed
- Where: src/app/api/polls/initialize-calendar/route.ts:50-71 (feed errors swallowed), 117-125 (chunk errors only logged), 37-46 (already-exists check)
- Problem: If gov.uk can't be reached when the admin presses "Initialise calendar", the year is created with no bank-holiday Sundays and the response says success. Because the poll now exists, pressing it again says "already initialised" and nothing can add them. A failed option chunk leaves the same half-built year. There is also no unique constraint on `polls.weekend_start_date`, so two simultaneous requests could create two polls (the button is disabled while running, so unlikely).
- Fix: Fail the request (and delete the poll) if the feed or any insert fails, or make a re-run top up missing options. Add a unique index for the yearly poll.

### BUG-14 Spectator and TV countdown trusts the viewer's clock
- Severity: low
- Size: S
- Confidence: likely
- Where: src/lib/live-spectator.ts:307-319 (`endsAt - nowMs`), src/lib/use-tv-feed.ts, src/app/api/tv/[id]/route.ts
- Problem: The running clock is the host phone's `endsAt` epoch compared to the viewer's `Date.now()`. A TV, console or laptop browser with a clock a minute out shows the wrong time left and level change.
- Fix: Have the TV route return server time (`Date.now()` or the Date header) and apply the offset on the client; for the Supabase spectator feed use `updated_at` vs receive time as the reference.

### BUG-15 Per-device "deleted game" list can hide a restored game on that device
- Severity: low
- Size: S
- Confidence: confirmed
- Where: src/components/HistoryActions.tsx:215-225 (`deleteGame(gameId)` also writes localStorage), src/components/RestoreButton.tsx:23 (`undeleteGame` clears only the current device), readers: games/page.tsx:91, Dashboard.tsx:62, ProfileClient.tsx:121, LeaderboardShifts.tsx:50, UnlockedAchievements.tsx:93
- Problem: If Toby deletes a game on his phone and later restores it from his laptop, the phone keeps a stale local id and keeps hiding that game on the games list, home, profile and achievements, while the server-rendered pages show it. Numbers then differ between pages on the same device. (Only the admin ever deletes, so it only affects Toby's devices.)
- Fix: Drop the localStorage delete overlay entirely (the DB copy is authoritative), or clear local ids that no longer appear in `deleted_games`.

### BUG-16 Poll calendar ignores load errors and has timezone and row-limit edges
- Severity: low
- Size: S
- Confidence: confirmed (errors); speculative (row limit)
- Where: src/app/games/poll/PollsCalendarClient.tsx:107-150 (`loadData`), line 115 `new Date(p.weekend_start_date).getFullYear()`
- Problem: Errors from the polls/options/rsvps reads are never checked. A failed polls read looks like "no calendar exists" and offers admins "Initialise calendar"; a failed rsvps read shows every night with zero votes. `new Date("2026-01-01")` is UTC midnight, so for someone west of Greenwich `getFullYear()` returns 2025 and the year looks missing. The rsvps select has no limit handling; PostgREST usually caps at 1000 rows, and a full year (about 110 nights x 12 players) could in theory pass that if everyone votes on everything.
- Fix: Check `error` on each read and show a retry message instead of an empty calendar; read the year with `slice(0,4)`; page or filter rsvps by date range.

### BUG-17 Game-day reminder skips "maybe" voters; web-push send can throw
- Severity: low
- Size: S
- Confidence: confirmed
- Where: src/lib/game-day-reminders.ts:62-67; src/lib/web-push.ts:52-58 and src/lib/push.ts:178-181
- Problem: `answered` includes "maybe", so people who said maybe are in neither list and get no "Poker tonight" push (the header comment says yes or unanswered, but maybes are the people who most need the nudge). Separately, `sendWebPushToUsers` awaits its subscription query with no try/catch although the file promises "Never throws"; a thrown error escapes `Promise.all` in `sendPushToUsers`. In game-day that happens after the claim is made and before the release, so the day's reminder would be lost for good.
- Fix: Treat maybe as "in" or as a third group with "Are you in?"; wrap the query in try/catch and return `errors`.

### BUG-18 `ilike` on player names treats `_` and `%` as wildcards
- Severity: low
- Size: S
- Confidence: confirmed
- Where: src/components/NavBar.tsx:96, src/app/account/page.tsx:156 and :201, src/app/signup/page.tsx:107, src/lib/payment-claims.ts:147
- Problem: Names may contain `_`. `ilike("name", "Big_Al")` also matches "BigXAl". Combined with `.maybeSingle()`, a second match makes the query error and the avatar (or duplicate-name check) silently comes back empty; on the avatar update it could target the wrong player. `escapeLike` already exists in payment-reminder.ts for this.
- Fix: Use `escapeLike` (or `eq` on a lower-cased column) for these case-insensitive name lookups.

### BUG-19 Achievements: a break-even night counts as a win, and badges can un-unlock
- Severity: low
- Size: S
- Confidence: confirmed
- Where: src/lib/achievements.ts:55-80 (`net >= 0` in First Blood / streaks), 118-129 (In The Black / Comeback Kid, `unlockedAt` = last session)
- Problem: A session with net 0 counts toward "Win three in a row" and "Win your first session". Badges are recomputed from history every time, so "In The Black" disappears again if a player's lifetime total dips negative, and its unlock date is the latest game, not the game that tipped it. The game-settled push can also announce an unlock that was already earned and lost earlier. No tests cover any of this.
- Fix: Use `net > 0` for "win" rules (or word the badges as "not losing"); store unlocked-at on first unlock or compute the date as the first session where the running total crossed zero; add tests for `evaluatePlayerAchievements` and `newlyEarned`.

### BUG-20 Settlement-reminder webhook call and cron dates
- Severity: low
- Size: S
- Confidence: confirmed
- Where: src/app/api/cron/settlement-reminders/route.ts (webhook `fetch`, no timeout); src/app/api/cron/poll-housekeeping/route.ts:90-94 (verdict window uses UTC dates), vs `todayIsoLondon` in the auto-confirm step; no `maxDuration` on either cron
- Problem: A hung webhook blocks the whole run until the platform kills it, after the pushes are already claimed. Within one cron file the verdict step uses the UTC date while auto-confirm uses the London date. At the scheduled 08:00 UTC they agree, but a manual re-run between 23:00 and 24:00 UTC during summer time would disagree by a day. The poll-housekeeping run chains five network-heavy steps in one request.
- Fix: Add `AbortSignal.timeout(5000)` to the webhook call, use `todayIsoLondon()` in the verdict step, and export `maxDuration` for both routes.

### BUG-21 Calendar feed (.ics) small defects
- Severity: low
- Size: S
- Confidence: confirmed
- Where: src/app/api/calendar.ics/route.ts:36-47 (`foldLine`), 118 (`DTSTAMP` = request time)
- Problem: Lines are folded at 75 characters, not 75 bytes, and could split an emoji (the summary contains "·" and "—"). Strict calendar apps may reject or garble long lines. Every event's DTSTAMP changes on every fetch, so some clients treat all events as modified each sync. Every past game is also emitted forever as an all-day event, so the feed grows with each game.
- Fix: Fold by UTF-8 bytes on character boundaries, use a stable DTSTAMP (the game's created time), and consider limiting historical events to the last 12 months. Add a small test for `foldLine`/`icsEscape`.

### BUG-22 Live-game and stats screens are very large
- Severity: low
- Size: L
- Confidence: confirmed
- Where: src/app/games/[id]/_live/LiveGameBoard.tsx (1770 lines), profile/[player]/ProfileClient.tsx (1016), games/poll/PollsCalendarClient.tsx (995), games/create/page.tsx (842), account/page.tsx (784), install/InstallGuide.tsx (682), GameHistoryDetails.tsx (658), games/poll/[id]/page.tsx (656)
- Problem: Previous review item 3.3 is still open. The riskiest specifics: the End Game / finalize logic and auto-balance live inside `calculateResults` in the 1770-line board; the cron verdict and confirm logic sit inside the route file (poll-housekeeping/route.ts, 329 lines) instead of testable functions; data loading is repeated in each client page (admin check, user map, avatar map).
- Fix: Extract in this order: finalize/save flow from LiveGameBoard into a hook, the cron verdict into `src/lib/poll-verdict.ts` with tests, then share a `usePollData` hook between the calendar and one-off poll pages.

### BUG-23 Test gaps around tricky non-money logic
- Severity: low
- Size: M
- Confidence: confirmed
- Where: src/lib/format.ts, src/lib/rsvp-action-token.ts, src/lib/push-sends.ts (`isoWeekKey`, `parseGameDate`, `formatStartTime`), src/lib/achievements.ts, src/lib/game-confirm.ts (`namesPreview`), src/lib/live-spectator.ts (timer maths), calendar.ics helpers, cron verdict logic
- Problem: There are 16 test files, none for these. `format.ts` date parsing decides sorting, seasons, recaps and cron windows; the RSVP token decides who may write a vote from a notification (expiry and tamper cases); `isoWeekKey` is the once-a-week key for reminders and has a year-boundary case (week 53 / week 1).
- Fix: Add focused tests: date formats incl. BST midnight and "1 Jan 00:30"; token round-trip, tampered signature, expired, wrong length; `isoWeekKey` for 2026-12-28, 2027-01-01 and 2027-01-04; the cron verdict table (leader in/out of window, quorum, all options past).

### BUG-24 Dead code and unused files
- Severity: nice-to-have
- Size: S
- Confidence: confirmed (no imports found)
- Where: src/components/LiveWatchBanner.tsx (74 lines) and src/components/PollBanner.tsx (209 lines), both replaced by HomeHero; `getDefaultLifetimeChartData` (LifetimeProfitChart.tsx:418); `useSessionItem` (use-hydration.ts:32); `toAvatarMap` (player-avatars.ts:54); `fetchAliasMap` / `canonicalisePlayerName` (aliases-db.ts, see BUG-6); about 14 inline profile-slug expressions that duplicate `profileSlug`
- Problem: Dead files get edited by mistake and confuse future changes.
- Fix: Delete the two components and the unused exports; use `profileSlug` everywhere.

### BUG-25 middleware.ts file name and missing global error page
- Severity: nice-to-have
- Size: S
- Confidence: likely
- Where: src/middleware.ts; src/app/error.tsx (no src/app/global-error.tsx)
- Problem: Next 16 renamed middleware to "proxy" (middleware.ts still works but is deprecated, so a deprecation warning is expected and a later release may drop it). `app/error.tsx` catches page errors but not errors thrown in the root layout itself, which would show the browser's plain error page; there is no `global-error.tsx`. The error page also prints the raw `error.message` to players.
- Fix: Rename to `src/proxy.ts` (check the Next 16 upgrade notes for the exported function name); add a small `global-error.tsx`; show only a friendly message and the digest in production.

### BUG-26 Second "Game on" push can be silent
- Severity: nice-to-have
- Size: S
- Confidence: likely
- Where: public/sw.js:140-143 (notification `tag: "rsvp:" + type`)
- Problem: Notifications with RSVP buttons share one tag per type, so a second "Game on, are you in?" for a different date replaces the first, and without `renotify: true` Android doesn't buzz for the replacement. Rarely matters unless BUG-1 sends two in a row.
- Fix: Include the date in the tag or set `renotify: true`.

---

## Notes for the lead
- Highest value fixes together: BUG-1 + BUG-2 (auto-confirm rules and an undo), BUG-3 (dating by start time), BUG-4 (deleted games reachable).
- BUG-5/6/10 share one theme: names are the join key everywhere, with no single canonical-name function. A small `canonicalName()` used at load time would remove most of them.
- From memory/context: nothing new worth saving beyond what the main session already knows.
