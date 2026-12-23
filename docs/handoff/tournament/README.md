# Tournament mode

Toby approved the drawings on 23 December 2026 ("Build it"). Branch `table-tools`, folder `wt-table-tools`. Nothing is live or
pushed. Going live needs Toby's yes for both the database change (`supabase/migrations/20261225_tournaments.sql`) and the push.

`tournament-1.png` to `-3.png` are the approved screens, `screens.html` made them, `art/` came from ComfyUI (`lastone` is spare).

## Built and committed

- `src/lib/tournament.ts`: all the sums, tested (money out always equals money in, over 500 made-up nights).
- Setting one up: `GameKindPicker` and `TournamentStep` on the new-game page.
- Saving: `games.tournament` keeps the places. The app copes until the column exists. Edits to a night keep it.
- The host's table: `TournamentBoard`, `TournamentSheets`, `TournamentWinner`. `LiveGameBootstrap` picks it, and it shares the
  cash table's saving, syncing and blind clock (`useBlindScheduleTimer` has a `blindWords` option, because blinds are chips).

## Still to do

1. **Not yet opened in a browser.** Play a whole night on the pretend database at 375px, then check 768px and wider.
2. The player's own phone (drawing 5): `LiveSpectatorBoard` needs a tournament view. It shows blinds as pounds until then.
3. The TV and `/admin/test-games` also write blinds as pounds. Share to TV (`../wt-share-to-tv`) changes the TV too: keep it small.
4. A board for wins and podiums, from `game.tournament.places`. Tournament money already joins the normal standings.
5. Test the database change on PGlite, as with 20261224: admins only, places kept after an edit, safe to run twice, undo works.
6. Changelog entry (next version number may clash with Share to TV), all checks, full build, pictures to Toby, then ask.

Food isn't on the tournament table: add it afterwards by editing the night, or decide whether the table needs it.
