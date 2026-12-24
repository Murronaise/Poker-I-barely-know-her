# Badges and awards: new words, then pictures (5.17)

Toby asked on 23 December 2026 whether the new picture tools were worth using on the rest of the site. The answer was
yes, in two places: the 21 achievement badges and the yearly awards. Toby picked "Badges and awards".

**State: built on 23 December as 2.12.208, from the designs Toby approved ("Build it").** `docs/handoff/CURRENT.md` says
whether it's live yet.

The look is the same as the tiles: glossy 3D with a neon edge (`docs/handoff/corner-icons/README.md` says how to make them).
`mock-up-pages.js` and `mock-up-poster.js` are the approved layouts, kept for the record.

## The 21 badges

Ids in the code stayed as they were. Only names, descriptions and pictures changed.

| Id | Name before | New name | New description | Picture | Colour |
|---|---|---|---|---|---|
| first-blood | First Blood | same | Win the very first night you play. | `duel`: a sword through the ace of hearts | yellow |
| hat-trick | Hat Trick | same | Win three nights in a row. | `rabbit`: out of a top hat, holding three cards | orange |
| five-timer | Five-Timer | **High Five** | Win five nights in a row. | `highfive`: a big cartoon glove | purple |
| big-spender | Big Spender | same | Buy in for £50 or more in one night. | `bubbly`: champagne on chips, not ice | cyan |
| high-roller | High Roller | same | Buy in for £500 in total. | `skate`: a gold roller skate on a chip stack | cyan |
| iron-stomach | Iron Stomach | **Double Figures** | Play 10 nights. | `balloons`: a 1 and a 0 | blue |
| centurion | Centurion | **Silver Jubilee** | Play 25 nights. | `cake`: silver, with 25 on top | cyan |
| the-regular | The Regular | same | Play 50 nights. | `pint`: a dimpled tankard | yellow |
| marathon-man | Marathon Man | **Centurion** | Play 100 nights. | `centurion`: a helmet with a crest of cards | orange |
| in-the-black | In The Black | same | Be in profit overall after 5 nights or more. | `piggy`: a black piggy bank | green |
| comeback-kid | Comeback Kid | **Late Bloomer** | Lose your first night, then be in profit after 5 or more. | `cactus`: with one huge flower | purple |
| foodie | Foodie | same | Eat £50 of game-night food in total. | `burger`: poker chips for patties | orange |
| dinners-on-me | Dinner's On Me | same | Spend more on food than on poker in one night. | `shirt`: covered in spaghetti | yellow |
| the-philanthropist | The Philanthropist | **Frequent Fryer** | Eat £200 of game-night food in total. | `fryer`: a chip basket with wings | purple |
| the-tank | The Tank | same | Lose three nights in a row. | `fishtank`: a sad goldfish over sunken chips | red |
| death-march | Death March | **Long Walk Home** | Lose five nights in a row. | `boots`: worn right through | purple |
| bad-beat | Bad Beat | same | Finish one night £50 or more down. | `beetroot`: a bruised, grumpy one | red |
| grand-slam | Grand Slam | **Ton Up** | Finish one night £100 or more up. | `ton`: a cast iron weight | yellow |
| steady-hand | Steady Hand | same | Finish within £1 of even, three times. | `scales`: chips dead level on both pans (made face-on, or they look uneven) | cyan |
| the-whale | The Whale | same | Buy in for £1,000 in total. | `whale`: spouting chips | blue |
| clean-sweep | Clean Sweep | same | Win three or more nights in a year, and never slip up. | `broom`: sweeping up chips | green |

The descriptions were checked against the rules in `src/lib/achievements.ts` on 23 December. First Blood only counts a win
on a player's very first night, so its old line ("Win your first ever night") could be read the wrong way.

**Why the names changed:** Iron Stomach is about turning up, not food. A centurion led about a hundred, not 25. Comeback Kid is
also a yearly award, for something else. £100 is a ton, not a grand. The Philanthropist buys takeaway, not other people
dinner. Death March is a grim name for a run of bad luck. Four pairs of badges also shared one icon.

## The yearly awards

| Id | Name | Picture | Colour |
|---|---|---|---|
| biggest-winner | Biggest Winner | `cup`: a trophy overflowing with chips | yellow |
| luckiest-night | Luckiest Night | `horseshoe`: with a four-leaf clover | cyan |
| most-improved | Most Improved | `butterfly`: just out of its cocoon, card suits on its wings | green |
| iron-man | Iron Man | `ironman`: a clothes iron with muscles | blue |
| most-rebuys | Rebuy Royalty | `crown`: chips for jewels | orange |
| comeback-kid | Comeback Kid | `kid`: a baby goat in boxing gloves | purple |
| felt-collector | Felt Collector, now **Bust of the Year** | `bust`: a cracked marble one in sunglasses | red |
| season-champion, quarter-champion | same | `belt`, already made | green |

The champions were going to be yellow, but stayed green: the gold belt stands out on it, and they don't get mistaken for
Biggest Winner.

Jokes added to go with the pictures (each award picks one):

- Most Improved: Started the year a caterpillar. Look at them now.
- Iron Man: Never misses a night, and never creases under pressure.
- Rebuy Royalty: Heavy is the head that keeps reaching for its wallet.
- Comeback Kid: Was on the ropes. Now won't stop going on about it. (Replaces "the night is never over", as the award is about the whole year.)
- Bust of the Year: Set in stone, unlike their chip stack.
- Season Champion: the line about a crown needs a belt instead, now that the crown belongs to Rebuy Royalty.

Iron Man's small line is now "out of 6", not "out of 6 nights", since "6 nights" is right above it.

## As built

- **A player's page** (`AchievementsGrid.tsx`): a cabinet, three to a row on a phone, five from 640 wide, seven from 768. An
  earned badge is lit in its colour on a glowing shelf, with its date. One not earned yet is grey with a padlock; its shelf is
  the progress bar, with the real figure under it, or "Not yet". Earned ones come first, newest first, then the closest. A
  phone starts with those and at least three more, in full rows, and "Show all 21" opens the rest.
- **Tap a badge** (`BadgePopup.tsx`): the picture large, how to earn it, the date or the progress, and who else has it.
- **A night's page:** "Earned that night", small cards with the picture, the face and the badge. Tapping one opens the same
  pop-up. The same cards, bigger, go on the screen at the end of a live game (both in `UnlockedAchievements.tsx`).
- **Trophy Cabinet:** a belt on a gold shelf for each quarter won, and a cup for each year (`Shelf.tsx` draws both cabinets).
- **Award cards** (`AwardsNight.tsx`, `.prize-picture` in `globals.css`): the picture on the right behind the words, and the
  unit of a long number on its own line. Which picture and colour goes with which award is in `src/lib/award-looks.ts`.
- **The picture for WhatsApp** (`src/lib/awards-poster.tsx`), for a year and for a quarter.

**Beyond the designs**, all told to Toby:

- First Blood and Late Bloomer say "Missed it" once someone's first night has ruled them out, and go to the end.
- In The Black counts nights up to five, then says what's left to win back ("£78 to go").
- Dinner's On Me shows the night that came closest ("£14 food, £25 poker").
- Clean Sweep only counts this year's nights, so it starts again each January. It's given at three wins from three and taken back
  if a later night that year isn't a win. The description says so.
- Amounts are rounded down, so a badge that's 1p short never says "£50 of £50". Sums are kept to the penny.

**Ids and rules are the same as before.** Old rules against new, on 168,000 made-up players' badges: no differences. So nobody
loses one. Never change an id: alerts and celebrations already sent are remembered by it.

## Drawing pictures on the server

Phones only open the share sheet within a few seconds of a tap, so the picture has to be quick. The first version took 3.9
seconds on this computer. It takes 0.75 now, the same as the plain list it replaced. The live site is about three times slower:
about two seconds for either picture, measured on 23 December.

- **Slow, measured:** blurs (text and box shadows), `overflow: hidden`, CSS gradients, masks and clip paths. Each one repaints
  the whole picture.
- **Quick:** one hand-written `<svg>` with the background, the glows and the empty cards in it, then pictures and words on top.
  `WebkitTextStroke` puts a dark edge behind the letters, with no blur.
- **WebP comes out blank**, so the eight award pictures have PNG copies in `src/lib/share-pictures`. `export.py` makes both.
- One award goes right across, then pairs. It's 1080 wide and never taller than 1350, the tallest WhatsApp shows whole.
- **The results poster** (`/api/share/game-poster`) had the same treatment in 2.12.210. It took 12 to 13 seconds on the live
  site and 6 to 7 here. It takes 2 to 4 there now, and about 1 here, and looks the same: checked against 14 made-up nights, pixel by pixel.
  `src/lib/soft-glow.tsx` makes a blur's glow or shadow out of gradients.
- **The poll poster** (`/api/share/poll-poster`) shares the results poster's background, so it's a little quicker. It still takes
  about 6 seconds here, because its four date tiles have real blurs of their own.

What the results poster taught us, measured here at 1080 x 1350:

- Every `<svg>` takes about 60 ms, however little is in it. The results poster has three, and draws everything together in them.
- A real blur takes 60 ms to half a second. The bigger the blur, the worse it is: Satori leaves a quarter of its size squared
  round it, so a 66px blur works on over 1,000 extra pixels each way.
- A gradient inside an `<svg>` takes a sixth of the time of the same gradient in CSS. Small CSS ones are fine.
- Satori masks and clips each picture to its own box. On one the size of the page, that's 85 ms for the mask and 125 for the
  clip. A `transform` that does nothing (`NO_MASK` in `poll-poster-ui.tsx`) leaves the mask out.
- A fragment (`<>…</>`) gets a box of its own with no width, so anything placed inside it by `right` lands in the wrong place.
  Use a list.
- `route.test.ts`, beside the results poster, fails if a blur or a fourth drawing creeps back in.

## The share buttons

All four (a year's awards, a quarter's, one night's results, two rivals) use `src/components/use-share-picture.ts`.

- If the phone won't open its share sheet because the picture took too long, it's kept, and one more tap shares it.
- The address has a `?v=` made from the numbers on the page. The live site keeps a copy of each picture for up to a day, and
  without that, a result that had been corrected would still go out with the old numbers.

## Checked

On a private copy with pretend logins:

- Every word fits at 320, 360, 375, 412, 768 and 1280 wide: all 21 badges, the pop-ups, both kinds of night card, seven yearly
  and four quarter awards. 1,140 words measured for how easy they are to read, at five widths. One was too faint, and is fixed.
- All 15 players' pages, including one with a single night and some with none (no cabinet).
- A game played to its end, with the badges and confetti. Tapping, tapping quickly, a keyboard, animations on and off, and the
  page behind staying still.
- The clock set to 1 January 2027: the year's winner gets the cup, and the last quarter's results open and can be shared.
- Both WhatsApp pictures with real photos, and with one to eight awards, long names and big numbers. The winner poster is the
  same file as on the live site, byte for byte.
- The share buttons with a pretend share sheet: it works, it's refused, it's closed, there's no picture, and on a computer.

**Not checked:** a real phone, an iPhone, or WhatsApp itself.

## The pictures

Descriptions are in `docs/handoff/corner-icons/ideas2.json`; `make.py` reads them. Everything is `neon` seed 1 except: piggy 2,
duel 2, boots 3, ton 3, kid 2, broom 2, cup 3, butterfly 3, fishtank 2, and scales `neon-front` 2 (a face-on version of
the look, for things that have to look level). Then `finish.py neon-badges <name>=<look>-<seed> ...`. Full-size originals are
in ComfyUI's `output\tiles` folder.

Lessons: say "stamped with one large plain £ pound sign" for coins, or they get dollar signs; "like a mouth" gives teeth;
"exactly two arms and exactly two gloves", or a boxer gets three.
