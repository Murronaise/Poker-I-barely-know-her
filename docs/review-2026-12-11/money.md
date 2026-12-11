# Money logic review (MON), 11 Dec 2026

**Summary.** The stored money is clean today: all 9 saved games balance exactly (buy-ins equal cash-outs, nets sum to £0.00), and every game has every non-host player ticked off. There are no orphaned settlement rows, no orphaned player rows and no negative amounts. The pence maths in the ledger, chip counter and payment links is sound.
The risks are in *how* money gets written and changed. A save or edit runs as several separate steps, so it can be left half done. Editing a game after people have paid gives no warning. Late-night games get dated the next day. Two phones on the live table can overwrite each other. The rebuy log and the paid/unpaid ticks leave no record behind.
No finding means a past payment was wrong. The top risks are MON-1 (a half-finished save can wipe a game's players), MON-2 (edits after settling) and MON-3/MON-4 (games put on the wrong date or season).

Database checks were read-only aggregate SELECTs, covering ids and totals only.

---

### MON-1 A game's players are deleted, then re-added, as separate steps, so a failure in between wipes the game
- Severity: high
- Size: M
- Confidence: confirmed (code); has not happened yet (DB: 0 games without players)
- Where: src/lib/games-db.ts:112-137 (`saveFinalizedGame`, used by End Game) and :292-315 (`updateGameAndPlayers`, used by Edit on the history page)
- Problem: Saving a game is three separate requests from the phone: (1) write the game row, (2) delete **all** its player rows, (3) insert the new player rows. If step 3 fails, the game is left with nobody in it. That can happen through lost signal, the phone locking, the app being closed, or a database rejection. The game then quietly drops out of everyone's balances, the ledger, the leaderboards and the seasons. Its "Paid" ticks point at nobody.
  - End Game can recover, because the live copy is kept until the save succeeds.
  - Edit on the history page cannot. The audit log entry is written only *after* success, so the old figures are gone.
  - A double-tap on End Game runs two saves at once. Their deletes and inserts interleave, and one of them reports "Couldn't save" even though the other worked.
- Fix: Move the whole save into one Postgres function (`save_game(game jsonb, players jsonb)`, SECURITY INVOKER so the admin-only rules still apply). It should write the game, replace the players in a single transaction, and refuse to save unless buy-ins equal cash-outs to the penny. Call it with `sb.rpc(...)` from both places. Disable the End Game button while a save is in flight. Add a test that a failed insert leaves the old players in place.

### MON-2 Editing a game after people have paid keeps their "Paid" ticks against the new amounts
- Severity: medium
- Size: S
- Confidence: confirmed (code); DB shows no edit has happened after settling yet
- Where: src/components/HistoryActions.tsx:168-210 (edit save); src/lib/settlements-db.ts (ticks keyed by `game_id + lower(name)`); src/app/api/payments/claims/[id]/route.ts:66-77 (confirm)
- Problem: A "Paid" tick only records "this name has paid for this game". It stores no amount. So when Toby edits a settled game (for example, fixing Sam's cash-out from £40 to £30), Sam still shows "Paid" and the extra £10 he now owes vanishes from every balance and reminder. Other edits cause similar problems:
  - Removing a player and re-adding them under a different spelling leaves the old tick orphaned, and the "new" player shows as owing the full amount.
  - A pending "I've paid £12.50" claim keeps its old amount. Confirming it marks the player square whatever they now owe.

  The edit form gives no warning about any of this.
- Fix: Add an `amount_pence` column to `game_settlements`, recorded at tick time. Treat a tick as settling the player only while that amount still matches the ledger figure; otherwise show "Paid £X, now owes £Y more". As a quick first step:
  - Show a warning in the edit modal when any player on the game is already ticked or has a pending claim.
  - After saving, clear ticks whose amount changed.
  - When confirming a claim, refuse (409) if the claim amount no longer matches the current figure.

### MON-3 Games that finish after midnight are dated (and seasoned) the next day
- Severity: medium
- Size: S
- Confidence: confirmed (code + DB)
- Where: src/app/games/[id]/_live/LiveGameBoard.tsx:1094 (`playedAt: new Date()` at End Game); src/lib/games-db.ts:99-100 (date label from that time); seasons and awards use `played_at` first (src/lib/seasons.ts `gameKey`, src/lib/awards.ts `gameKey`)
- Problem: The game's date is the moment End Game is pressed, so a Saturday game that ends at 2am is stored as Sunday. This is already in the data:
  - Game `05l1ij1` ran 8h40m and was saved at 02:22 on 30 Aug, so it is labelled "30 Aug" although it started on the evening of the 29th.
  - The 4 Dec game (`h718u9q`, first session started 21:02) is stored as 5 Dec.

  It matters for money and trophies at a season boundary. A New Year's Eve game that ends after midnight (the group has played on 31 Dec before) would count towards 2027 and Q1 2027 instead of 2026 and Q4. That changes the Q4 champion and the awards night currently being promoted.
- Fix: Use the start of the night for the date: the "start" event's time, or a rule such as "finishing before 6am counts as the previous day". Keep the end time separately if it's wanted. Add a seasons test for a game that starts on 31 Dec at 20:00 and ends at 01:30.

### MON-4 Typing a date in the Edit box can put the game on a different date from the one shown
- Severity: medium
- Size: S
- Confidence: confirmed (code)
- Where: src/lib/games-db.ts:238-244 (`parseDate` uses `new Date(text)`) vs :282 (`date_label` uses the UK-aware `formatGameDate`); free-text input in src/components/HistoryActions.tsx (Date field)
- Problem: The edited date is read two different ways:
  - The label uses the app's own UK date reader.
  - The stored timestamp, which drives sorting, seasons and awards, uses the browser's reader. That reader takes "05/12/2026" as **12 May** (US order) and can't read "13/12/2026" at all, in which case it silently keeps the old date.

  Either way the page says "5 Dec 2026" while the game is sorted and seasoned as 12 May, or as its old date. Every edit also resets the time to midnight on the editor's device, so editing abroad shifts the day.
- Fix: Build `played_at` from `parseGameDate(input)` (src/lib/format.ts) at a fixed London evening time, and reject input it can't read ("Use a date like 5 Dec 2026"). Better still, use a date picker (`<input type="date">`).

### MON-5 Two phones on the live table can overwrite each other's rebuys
- Severity: medium
- Size: M
- Confidence: likely
- Where: src/lib/live-games-db.ts:493 (`flushOnExit`) called from src/app/games/[id]/_live/LiveGameBoard.tsx:401-419; conflict prompt in LiveGameBootstrap.tsx:110-118
- Problem: Each phone saves the **whole** table, not individual changes. When a phone's screen locks or the app is switched away, it saves immediately and skips the "has someone else changed this?" check. So if phone A records a rebuy and locks its screen within about 2.5 seconds, its copy replaces whatever phone B saved in the meantime, which might be B's rebuy for someone else. Phone B then gets "updated on another device: Load latest / Keep mine". Both choices throw one phone's change away, and the prompt doesn't say what differs. One missed £25 rebuy unbalances the night and invites Auto-Balance (MON-10) to spread the error across the winners.
- Fix:
  - Make the save conditional, so it only overwrites if the row's `updated_at` is still the one this phone last saw (an RPC, or an `update ... where updated_at = X` instead of an upsert). Apply the same rule to the screen-lock save.
  - In the conflict prompt, list per-player buy-in and cash-out differences between the two copies, so the host can re-enter the missing one.
  - Longer term, merge event lists (rebuys are append-only) instead of choosing one whole copy.

### MON-6 The rebuy/bust log is deleted when the game is saved, so disputes can't be checked
- Severity: medium
- Size: M
- Confidence: confirmed (code)
- Where: src/lib/live-games-db.ts:558 (`discardRemote` deletes the `live_games` row after End Game); `game_players` stores only total buy-in, cash-out and food (supabase/migrations/create_games_tables.sql)
- Problem: During the game every rebuy, join, bust and correction is logged with a time. When the game is saved, only each player's totals are kept and the log is thrown away. If someone later says "I only rebought once", there is no record to check. The "Most rebuys" award has to *estimate* rebuys from the totals (src/lib/awards.ts header), which miscounts odd amounts such as a £10 top-up on a £25 night.
- Fix: When saving, store the final event list with the game, either as an `events jsonb` column on `games` or as a `game_events` table, inside the same transaction as MON-1. Show it read-only on the history page. Use real rebuy counts in awards where available.

### MON-7 "Paid" ticks, un-ticks and "Reset settlement" leave no audit trail; one tap un-pays someone
- Severity: medium
- Size: S
- Confidence: confirmed (code + DB)
- Where: src/lib/settlements-db.ts `togglePlayerSettledDb` / `clearGameSettlementDb`; src/components/SettlementSettleButton.tsx (no confirm); src/app/api/payments/payouts/route.ts and claims/[id]/route.ts
- Problem: The database has 33 settlement ticks but **0** audit entries of type "settlement". The audit table allows that type, but nothing ever writes it. Several things follow:
  - Tapping a green "Paid" button un-ticks the player immediately, with no confirmation, and nothing records who did it or what was there before.
  - "Reset settlement" wipes a whole game's ticks the same way.
  - If a player withdraws an "I've paid" claim at the moment Toby confirms it, the tick is written but the confirm reports "already resolved".

  With real debts involved, there is no way to answer "when did Kai's payment get un-marked?"
- Fix: Call `recordAudit("settlement", gameId, "mark_paid" | "unmark" | "reset", { player, amountPence })` in all four write paths. Ask for confirmation before un-ticking a paid player. In the claim confirm route, update the claim first (`where status='pending'`) and only insert the tick if that succeeded.

### MON-8 If a database read fails, money screens show wrong balances instead of an error
- Severity: low
- Size: S
- Confidence: confirmed (code)
- Where: src/lib/ledger.ts:48 (`loadAllSettlements` returns an empty map on error); src/components/AccountBalance.tsx:55-78; src/lib/game-store.ts:162-165 (falls back to the hard-coded seed games); src/lib/soft-delete-db.ts `fetchDeletedGameIds` (empty set on error); src/app/api/cron/settlement-reminders/route.ts:132-138
- Problem: On a blip, a player's account page treats "couldn't load ticks" as "nobody has paid anything". It shows them owing on every game back to 2020 and offers "I've paid" buttons. The weekly reminder job is careful with ticks and claims (it stops on error), but it still loads games through `fetchEffectiveGames`. That swallows errors and falls back to the seed list, and treats a failed "deleted games" read as "nothing deleted". So a blip could produce reminders for deleted or out-of-date games.
- Fix: In AccountBalance and the profile tile, call `loadAllSettlements(sb, { throwOnError: true })` and show "Couldn't load your balance" on failure. In the cron, load games with `fetchSavedGamesOrThrow` plus a strict read of deleted games, and abort the run on error.

### MON-9 End Game accepts a 1p mismatch, and Auto-Balance can leave pennies over or hide a counting mistake
- Severity: low
- Size: S
- Confidence: confirmed (code); DB shows every saved game balanced exactly
- Where: src/app/games/[id]/_live/LiveGameBoard.tsx:1031-1061
- Problem:
  - The End Game check works in floating-point pounds and allows a difference up to £0.01. The chip counter, by contrast, works in exact pence.
  - Auto-Balance multiplies every cash-out by the same factor and rounds each one separately. With 6-8 players the total can still be a few pence off, which sends the host round the loop again.
  - More importantly, a real mistake (a missed rebuy, see MON-5) gets shared out across the winners in proportion to their stacks, instead of being found.
- Fix: Do the check and the scaling in whole pence (`toPence`), require an exact match, and give any leftover pennies to the largest stack. Have the mismatch toast point to the event log and chip counter first, and offer Auto-Balance only as a last resort with the per-player changes shown.

### MON-10 An unfinished live game from 4 Dec is still in the database
- Severity: low
- Size: S
- Confidence: confirmed (DB)
- Where: table `live_games`, row `jxk5i1k` (not a test game; never saved)
- Problem: On 4 Dec a live game started at 21:02 with 6 players and £225 of buy-ins. Five players were marked bust with £0 and one was left in, and it was last touched at 23:19. A new game (`h718u9q`, 7 players, £335) was started about a minute later and is the one that was saved, with a duration of 3h26m. That looks like a restart. The app gave no warning that another game was unfinished, and the first table never gets cleaned up. **Toby should confirm** that all of the first session's buy-ins were carried into the saved game. If not, some of that night's money isn't in the record.
- Fix: When creating a game, warn if an unfinished live game exists ("Resume or discard?"). Add a "stale live games" list with a Discard button on /admin/test-games or /admin.

### MON-11 Deleted games can still be paid, claimed and settled by direct link
- Severity: low
- Size: S
- Confidence: confirmed (code)
- Where: src/app/games/history/[id]/page.tsx:46; src/app/api/payments/claims/route.ts:54; claims/[id]/route.ts:95; payouts/route.ts:49; push/game-settled route (all use `fetchSavedGame` without checking `deleted_games`)
- Problem: A soft-deleted game drops out of every list and balance, but its history page still opens from an old WhatsApp link or push notification. On that page a player can tap "I've paid" and Toby can mark ticks or payouts. Those records then sit against a game nobody can see.
- Fix: In these four routes and the history page, return 404 (or an "This game was deleted" banner with no pay buttons) when the id is in `deleted_games`.

### MON-12 "Player Merge" doesn't merge anything in stats, seasons or awards
- Severity: low (no aliases exist yet)
- Size: M
- Confidence: confirmed (code + DB: 0 aliases)
- Where: src/app/admin/merge/page.tsx; aliases are only read in src/lib/payment-claims.ts, push-sends.ts and admin/payouts; not in leaderboard-data.ts, seasons.ts, awards.ts or the recap
- Problem: The merge page says it collapses name variants "into a single roster entry". In practice an alias only affects who gets pushed and who may claim a payment. Leaderboards, seasons, champions and awards still count "Tobby" and "Toby" as two people. Payments are correctly kept per roster name, so this splits trophies, not debts.
- Fix: Apply `canonicalisePlayerName` once, in `getEffectiveHistoricalGamesWith`, to a display/stat copy of each player name. Keep ledger and settlement keys on the raw roster name, and test that both stay consistent.

### MON-13 A break-even night counts as a "win" on leaderboards but not in seasons or awards
- Severity: low
- Size: S
- Confidence: confirmed (code)
- Where: src/lib/leaderboard-data.ts:108 (`net >= 0`) vs src/lib/seasons.ts (`net > 0.005`) and awards
- Problem: The same night is a win on one page and not a win on another, so win rates and the "Probably Cheating" board don't agree with the season tables.
- Fix: Move "is this a win" into one shared helper (net > 0.5p) and use it everywhere.

### MON-14 Pay-winners pays gross winnings even when the same player still owes on another game
- Severity: nice-to-have
- Size: S
- Confidence: confirmed (code)
- Where: src/app/admin/payouts/page.tsx:41-61; src/components/PayoutsBoard.tsx
- Problem: The pay-winners list totals what Toby owes each winner but ignores what that same player still owes Toby on other games. The account page and the weekly reminder both net the two. So Toby can pay out £30 and then chase the same person for £20, when a £10 transfer would have settled both.
- Fix: Show "they owe you £20 on 5 Dec" on the winner's card, with a "settle the difference" option that ticks both games after one net payment. Also page through `game_settlements` reads (ledger.ts:48, shared-data.ts:68). They are currently unpaged and would silently stop at Supabase's 1,000-row limit. That is years away at 33 rows today, but it would be a silent cut-off.

---

**Checked and fine:**
- Pence rounding in ledger, chip counter and payment links (`toFixed(2)`).
- The "I've paid" duplicate guard (partial unique index) and the server-side amount calculation.
- Claim RLS (own name or alias only, not already settled).
- Admin checks on the payouts and claims routes.
- Food handling (admin is also the food payer).
- London-time day handling in seasons.
- In the DB: no settlements on deleted, missing or zero-balance players; total_pot equals buy-ins for every game; no duplicate or untrimmed name variants.
