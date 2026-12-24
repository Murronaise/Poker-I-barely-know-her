# Tournament mode

Toby approved the drawings on 23 December 2026 ("Build it"). Finished on 24 December as 2.12.220. Nothing is live or
pushed. Going live needs Toby's yes for both the database change (`supabase/migrations/20261225_tournaments.sql`) and the push.

`tournament-1.png` to `-3.png` are the approved screens, `screens.html` made them, `art/` came from ComfyUI (`lastone` is spare).

## Built and committed

- `src/lib/tournament.ts`: all the sums, tested (money out always equals money in, over 500 made-up nights).
- Setting one up: `PlayingFor` (cash, points or tournament) and `TournamentStep` on the new-game page.
- Saving: `games.tournament` keeps the places. The app copes until the column exists. Edits to a night keep it.
- The host's table: `TournamentBoard`, `TournamentSheets`, `TournamentWinner`. `LiveGameBootstrap` picks it, and it shares the
  cash table's saving, syncing and blind clock (`useBlindScheduleTimer` has a `blindWords` option, because blinds are chips).

- A player's phone: `TournamentWatch`, which `LiveSpectatorBoard` hands over to. The TV and Share to TV show blinds in chips and
  the prizes as the pot.
- `Silverware`, a board for wins, hidden until there's been a tournament. Top of the League goes by place on these nights.

## Checked on 24 December, on the private copy

Whole nights at 320, 360, 375 and 1280 wide: buying back in, undo, a reload, a latecomer, no bounties, sharing the prizes, and
saving with no signal (it saves itself). Money always came to nothing left over. The database change passed on a throwaway
database: runs twice, hosts only, an edit keeps the places, undo works. The live `save_game` matches the one it's built on.

**Not checked:** a real phone or TV, breaks played through in a browser, or two hosts' phones clashing (it asks which to keep,
and can't join both).

Food isn't on the tournament table: add it afterwards by editing the night. New game offers tournaments only once the
`games.tournament` column exists.
