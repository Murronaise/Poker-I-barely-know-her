# Table looks (5.11), built in 2.12.204

The host picks how the live table looks. Players' phones and the TV follow within seconds. Toby
approved all of it on 23 December 2026 ("Build it all"). The drafts are in commit `0aa778a`.

## What it does

- **Six felts:** Classic green, Midnight blue, Burgundy, Royal purple, High roller, Flamingo.
- **Six card backs, picked separately:** Neon, Vegas red, Vegas blue, High roller, Harlequin, Flamingo.
  They show in the deal, on covered cards in the Hand Helper and in the results before each row turns.
- **Three special nights**, each with its own cloth, cards and decorations. Christmas comes on by itself
  from 1 December to 1 January and Halloween from 25 to 31 October. Birthday is picked by hand, with
  whose it is (party hat, gold seat). No birthdays are stored.
- The picker is "Table look" in the table's ••• menu, or the Look button on tablets and computers. The
  table changes behind it. Tapping a card back deals one quick round.
- The next game starts with the last look used on that phone. If the host turns Christmas or Halloween
  off, it stays off for the rest of that season. A birthday never carries over.

## Rules

- Names, money and buttons sit on dark plates, so they read the same on every colour.
- Colours that mean something never change: green in, red bust, cyan blinds, yellow food.
- What's left on the clock suits the cloth, until the last minute: then yellow, and red at time's up.
- A plain felt in December changes the table only. The site's own lights and hats stay. A special night
  replaces them, on the table, watch and TV screens only.

## Where it is

- `src/lib/table-looks.ts`: what can be picked, what each tap does, the seasons, and what a game starts
  with. No React, so the server uses it too. `parseTableLook` cleans anything saved.
- `src/app/table-looks.css`: every colour, as variables set by `data-table-look` and `data-card-back`
  on `<html>`. The classes `table-cloth`, `table-rail`, `table-felt`, `table-room`, `clock-*` and
  `card-back` use them. `--dim` darkens a cloth for a pop-up.
- `src/lib/use-festive.ts`: `useWearLook` dresses a screen while it's up. `useNight`, `useHat` and
  `useFestive` say which decorations to draw.
- `src/app/games/[id]/_live/TableLookSheet.tsx`: the picker.
- The look is saved in the live game's own data as `look`. No database change. The TV gets its own
  trimmed copy, so anything new for it has to be added in `src/app/api/tv/[id]/route.ts`.
- `public/looks/`: the artwork. `weave.png` is the cloth's grain, a picture because working it out live
  is too heavy for phones. `scripts/draw-festive.mjs` draws the Christmas card back.

**A new felt** needs a line in `FELTS` and a line in `table-looks.css`. **A new card back** needs a line
in `BACKS`, one in the CSS and `public/looks/back-<name>.svg`. The tests say if one is missing.

## Checked, on the private copy

Thirty screens in all nine looks, with every word measured (4.5 to 1, or 3 to 1 for big text). The
picker from 320x568 to 1440 wide, with 2, 4, 6 and 12 players. A player's phone and the TV following,
quick taps, a reload, the next game, leaving the table, animations off, an older game with no look,
July, late October, November and December, and games ended in three looks.

**Not checked:** a real phone, an iPhone, or an older phone's smoothness.
