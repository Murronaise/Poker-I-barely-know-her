# Badges and awards: new words, then pictures (5.17)

Toby asked on 23 December 2026 whether the new picture tools were worth using on the rest of the site. The answer was
yes, in two places: the 21 achievement badges and the yearly awards. Toby picked "Badges and awards".

**State: designs made and sent to Toby on 23 December, about 16:45 UTC. Waiting for a yes before building.**

**Order of work:** words first, then pictures, then designs to Toby. **Nothing goes into the app until Toby says yes.**
The look is the same as the tiles: glossy 3D with a neon edge (`docs/handoff/corner-icons/README.md` says how to make them).

## The 21 badges

Ids in the code stay as they are. Only names, descriptions and pictures change.

| Id | Name now | New name | New description | Picture | Colour |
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
| clean-sweep | Clean Sweep | same | Win every night you play in a year, at least three. | `broom`: sweeping up chips | green |

The descriptions were checked against the rules in `src/lib/achievements.ts` on 23 December. First Blood only counts a win
on a player's very first night, so its old line ("Win your first ever night") could be read the wrong way.

**Why the names change:** Iron Stomach is about turning up, not food. A centurion led about a hundred, not 25. Comeback Kid is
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
| season-champion, quarter-champion | same | `belt`, already made | yellow |

Jokes to add, to go with the pictures (each award picks one):

- Most Improved: Started the year a caterpillar. Look at them now.
- Iron Man: Never misses a night, and never creases under pressure.
- Rebuy Royalty: Heavy is the head that keeps reaching for its wallet.
- Comeback Kid: Was on the ropes. Now won't stop going on about it. (Replaces "the night is never over", as the award is about the whole year.)
- Bust of the Year: Set in stone, unlike their chip stack.
- Season Champion: the line about a crown needs a belt instead, now that the crown belongs to Rebuy Royalty.

Iron Man's small line becomes "out of 6", not "out of 6 nights", since "6 nights" is right above it.

## The designs

`mock-up-pages.js` and `mock-up-poster.js` hold the layouts (sizes, colours, glows). They were laid over the real pages of
a private copy, at 320, 375, 412 and 1280 wide.

- **A player's page:** a cabinet, three to a row on a phone. An earned badge is lit in its colour on a glowing shelf, with
  its date. One not earned yet is grey with a padlock; its shelf is the progress bar, with the real figure under it
  ("7 of 10 nights", "£34 of £50") or "Not yet".
- **Tap a badge:** the picture large, how to earn it, the date or the progress, and who else has it.
- **A night's page:** "Earned that night", small cards with the picture, the face and the badge. The same cards, bigger, go on
  the screen at the end of a live game.
- **Trophy Cabinet:** a belt on a gold shelf for each quarter won.
- **Award cards:** the picture on the right behind the words, and the unit of a long number on its own line.
- **The picture for WhatsApp:** cards instead of rows. The quarter's one gets the same look.

**To sort out in the build:**

- At 320 wide the "Earned that night" cards are too narrow for two across, and the big cup touches the winner's number.
- Seven or so badges to a row on a computer. The mock-up only suits a phone.
- Clean Sweep counts progress from past years, which can't be completed any more, so it can sort as the closest to being
  earned. It should only look at the latest year.
- The pictures for WhatsApp are drawn by the server. Check it can show WebP; if not, keep PNG copies for it.
- Don't touch ids or rules. Earned badges depend on them. A few names are quoted in `achievements.test.ts`,
  `awards.test.ts` and comments.
- Leave old lines in What's new as they are.

## The pictures

Descriptions are in `docs/handoff/corner-icons/ideas2.json`; `make.py` reads them. Everything is `neon` seed 1 except: piggy 2,
duel 2, boots 3, ton 3, kid 2, broom 2, cup 3, butterfly 3, fishtank 2, and scales `neon-front` 2 (a face-on version of
the look, for things that have to look level). Then `finish.py neon-badges <name>=<look>-<seed> ...`. Full-size originals are
in ComfyUI's `output\tiles` folder.

Lessons: say "stamped with one large plain £ pound sign" for coins, or they get dollar signs; "like a mouth" gives teeth;
"exactly two arms and exactly two gloves", or a boxer gets three.
