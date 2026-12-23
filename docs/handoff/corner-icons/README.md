# Better corner icons (5.16): waiting for Toby to pick a style

Toby, 23 December 2026: "On the tiles across the app where we have icons on the corners, I want to
improve these, a lot of them are very basic."

**Nothing is built.** `styles.html` in this folder shows the same tiles as they are today and in three
styles. Open it in a browser. The drawings in it are the real ones to build from; its names and
numbers are made up.

1. **Real things:** solid, lit objects in the tile's own colour, dropping into place. (My pick: it goes
   with the chips and felt, and the clock and calendar can show the real figure.)
2. **Neon signs:** glowing tubes that flicker on once.
3. **Live pictures:** tiny charts and faces from the real figures. The most work, as each tile has to
   be handed its own data.

## Where they are

| Where | Today | Drawn already? |
|---|---|---|
| `src/components/StatTile.tsx`, bottom right. Used on Home, Stats, Past Sessions and player pages | cards, £ bucket, full bucket, people, target, £, clock, calendar, pizza, falling line, spade | All but the spade ("Nights" on player pages), which can use the cards |
| Award cards on Home, `src/components/home/SuperlativesMarquee.tsx` | trophy, swords, £ coin, anchor, pizza, timer, lightning, at 7% strength | Trophy, swords, pizza, clock. The £ chip can stand in for the coin. Still to draw: The Pit, Cardiac Episode |
| Season race, `src/components/home/SeasonRace.tsx` | trophy | Yes |
| Leaderboards heading, `src/app/leaderboards/page.tsx` | trophy | Yes |
| `src/components/SeasonChampions.tsx` | crown | No |
| Your card on Me, `src/app/account/_components/MemberDashboard.tsx` | a faint spade | Not needed: it's a pattern, not an icon |

## Rules

- **The pot is a bucket with a £ on it.** Toby chose that before, because coins read as "1s" and a crown
  reads as a winner (see `src/components/icons/PotBucket.tsx`).
- Each colour has one job (the list is in `StatTile.tsx`), so a drawing only uses shades of its tile's
  colour, white and near-black. Gold is only for winners.
- The number always wins. The drawing sits behind it, and the number has a dark edge to it. The
  tightest are "£4,320.00" and "Wednesday" on a 320 phone.
- They move once, when they come into view, and not at all with animations turned off. Never animate a
  blur or a shadow: it makes phones stutter.

## Building it

1. One component, `TilePicture`, with the drawings by name. `StatTile` takes a name instead of a
   `LucideIcon`. Colours come from the tile's own `--tile`. Gradients need ids of their own on every
   copy (`useId`), or two tiles will share one.
2. Then the big cards.
3. Check every page that has them at 320, 375 and 412 and on a computer, with animations off, and that the
   Home cards still drag (their wiring is protected, see `AGENTS.md`).
