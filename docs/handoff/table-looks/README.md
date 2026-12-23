# Table looks (5.11): the design

**Not built.** Drafts went to Toby on 23 December 2026: five pictures and a tappable demo (a private
artifact called "Table looks"). Build only what Toby approves.

## What it is

The host picks how the live table looks. Players' phones and the TV follow within seconds.

- **Six felts:** Classic green (a touch brighter than today's), Midnight blue, Burgundy, Royal purple,
  High roller (black with gold), Flamingo (pink).
- **Six card backs, picked separately:** Neon (today's), Vegas red, Vegas blue, High roller, Harlequin,
  Flamingo. They show in the deal, on covered cards in the Hand Helper and in the results reveal.
- **Three special nights**, each with its own cloth, cards and decorations:
  - Christmas comes on by itself from 1 December to 1 January, as the festive look does now.
  - Halloween comes on by itself from 25 to 31 October.
  - Birthday is picked by hand, along with whose it is (party hat, gold seat). No birthdays are stored.
- The picker is "Table look" in the table's "..." menu: a sheet over the bottom half, so the table
  changes in view. Tapping a card back deals one quick round. A felt and any card back can be mixed,
  also on a special night. The next game starts with the last look used on that phone.

## Rules

- Names, money and buttons sit on dark plates, so they read the same on every colour.
- On the results, each player still to come shows their four cards face down, in the chosen back.
- Colours that mean something never change: green in, red bust, cyan blinds, yellow food.
- What's left on the clock is tinted to suit the cloth. In the last minute that turns yellow, and at
  time's up red, with a bright ring round the clock. "Next level" stays cyan.
- Picking another felt in December changes the table only. The site's own lights and hats stay.

## Files here

- `makecss.py` paints the looks. The colours of every look are in `L`, the cloth in `cloth`, which card
  goes with which look in `GOES`. `tag.js` names the parts of today's page that it paints.
- `art/`: the card backs, garland, bunting, hats, cobweb, bats, confetti and knitted band. `backs.py`
  draws the backs, `art.py` most of the rest. `garland-halloween.svg` and `knit.svg` were made by hand.
- `picker/`: the picker's markup, styles and behaviour from the demo.

## Building it

1. No database change. Put the look in the live game's own data as an optional `look` on
   `LiveGameSnapshot` (`src/lib/live-game-store.ts`); the watch and TV screens already read it.
   Check whatever is saved before using it, and fall back to green.
2. Turn the greens written into `src/app/games/[id]/_live/*` into CSS variables, then do the same in
   `globals.css` (`.table-felt`), `HandOfTheNight.tsx`, `LiveSpectatorBoard.tsx` and `TvBoard.tsx`.
   The sheets are attached to `<body>`, so the look has to be set on `<html>` or handed to each one.
3. Card backs: `CardBack` in `DealAnimation.tsx`, `CardSpace` in `cardSheet.tsx`, and `HiddenRow` in
   `StandingsTable.tsx`, whose rows also need a dark plate each. Leave the invites' own card alone.
4. The "..." menu gets a ninth line. On a short phone it must scroll clear of the bottom bar.
5. Tablets and computers have no "..." menu, so the picker needs a button beside Seats, Chips and TV.
6. The drafts draw the cloth's grain with an SVG filter. Save it as a small picture instead, so older
   phones don't have to work it out while scrolling.

## Checked on the drafts

- Seven real screens (table, timer, Hand Helper, menu, results, watch, TV) in nine looks, on a phone
  412 wide and a 1280 TV: every word
  is at least 4.5 to 1 against what's behind it, or 3 to 1 for big text. The only fainter marks are the
  "+" in the next empty card slot, as today, and words sliding off the TV's ticker.
- The players' and TV clocks have small words today at 3.9 to 4.4 to 1. The new ones all pass.
- The demo at 360x640, 412x720 and with animations off.

**Not checked:** a real phone, an iPhone, or how smoothly the cloth scrolls on an older phone. The
smaller pop-ups (buy-ins, counting chips, settling up) weren't drawn: they'd take the same cloth.
