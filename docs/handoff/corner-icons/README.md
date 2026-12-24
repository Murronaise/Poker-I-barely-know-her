# Better corner icons (5.16): new words first, then new pictures

**Built on 23 December 2026 as 2.12.206** and live since that day. Toby left the choice of
look to Claude: glossy 3D, tied to the app's neon. The hand drawings below were an earlier try and aren't used.

**Toby's answer, the same day:** "Images aren't quite as good as I was hoping for. Can you setup comfy UI on my
computer or something that will let you generate better images". Nothing was said against the words. So the
drawings here are out, and a picture generator is going on Toby's computer instead: see "Better pictures" below.
The subjects, layering and measurements still stand.

## What Toby asked for

> On the tiles across the app where we have icons on the corners, I want to improve these, a lot of them are very basic

Round 1 (`styles.html` here) offered three styles. The answers, in order:

> Probably real things but it seems like you're just adapting what's there already. Think about replacing
> icons with something better or more fitting. See what you can do. Make sure you consider the text on the
> tile as well to ensure it fits properly and nothing is obscured

> It can overlap, so long as the text is still easy to read, just needs appropriate layering

> Should probably have got you to check through the titles and descriptions first to see if they could be
> improved, then look at the icons

So: get the words right, then draw something that tells the same joke, and keep the words in front.

## Files here

- `pictures.html`: all thirty pictures on one page. Open it in a browser.
- `drawings.js`: the drawings. `SMALL` is the tiles, `BIG` is the awards and other large cards.
- `layering.js`: the script that put the new words and pictures onto the app's real pages. It has the exact
  sizes, fades and shading that passed the checks below. It isn't app code; it's the pattern to follow.
- `styles.html`: round 1, for the record.

## The words

What was wrong: "7p" beside a £ figure reads as seven pence. The same number was "Total Pot" on Home and
"Lifetime Pot" on Past Sessions. "Session", "game" and "night" all meant the same thing. Some small print only
repeated the title, and Past Sessions had none.

### Tiles

| Page | Today | New | Picture |
|---|---|---|---|
| Home | Sessions / game nights | Game nights / since 2020 | `lamp`: the lamp over the table, switched on |
| Home | Total Pot / all time | Total pot / £X a night | `safe`: an open safe |
| Home | Players / on the roster | Players / on the books | `shades`: a poker face, cap and shades |
| Home | Biggest Pot / date | no change | `summit`: a mountain of chips with a flag on top |
| Stats | Total Pot / across N sessions | Total pot / across N nights | `safe` |
| Stats | Avg Pot / per session | Average pot / per night | `heap`: one night's chips on the felt |
| Stats | Avg Players / per game | Seats filled / on average | `chairs`: the real number of chairs filled |
| Stats | Food Spend / all sessions | Food bill / £X a night | `pizza`: an open box, one slice left |
| Stats | Biggest Pot / date · 7p | Biggest pot / date, 7 players | `summit` |
| Stats | Smallest Pot / date · 4p | Smallest pot / date, 4 players | `moth`: an empty wallet, and a moth |
| Past Sessions | Total Sessions | Game nights / since 2020 | `lamp` |
| Past Sessions | Lifetime Pot | Total pot / £X a night | `safe` |
| Past Sessions | Avg Duration | A night lasts / on average | `hourglass`: running chips, not sand |
| Past Sessions | Most Active Day | Usual night / N of N nights | `rack`: chips for each day, the real counts, busiest one lit |
| Player page | Nights / played | Turned up / of N nights | `stamps`: a loyalty card, a stamp a night, full at ten |
| Player page | Win rate / N of N won | no change | `aces`: A A K K, the best start in Omaha |
| Player page | Avg buy-in / per night | Buy-in / on average | `notes`: notes in a money clip |
| Player page | Food / all nights | Food bill / all nights | `pizza` |

### Awards

A blank in "New words" means the words stay as they are.

| Award | New title | New words | Picture |
|---|---|---|---|
| Money Printer (`overall-leader`) | | | `printer`: a machine printing £20 notes |
| Probably Cheating (`the-shark`) | | Highest win rate. Funny how they always wear long sleeves. | `sleeve`: an ace up it |
| Jackpot Night (`the-jackpot`) | | | `slots`: 777 |
| Hedge Fund (`the-hedge-fund`) | | | `hedge`: clipped into a £ |
| Bread Winner (`the-bread-winner`) | Breadwinner | Highest average profit per night. Puts food on the table, with our money. | `loaf`: with a winner's rosette |
| On a Heater (`the-heater`) | | Most winning nights in a row. Someone check the deck. | `heater`: a bar fire with chips alight on top |
| Purple Patch (`the-in-form`) | | Most profit over their last 5 nights. Past glories don't count here. | `patch`: sewn onto denim |
| Lazarus (`the-lazarus`) | | | `lazarus`: a hand out of the grave, holding a wallet |
| Ice in the Veins (`the-rock`) | | | `iced`: a heart in an ice cube |
| Mortgage Material (`the-whale`) | Second Mortgage | | `house`: built of cards, SOLD |
| The Pit (`the-tank`) | Rock Bottom | Worst loss in a single night. We don't talk about it. | `pit`: a hole in the felt, a white flag |
| Walked Under a Ladder (`the-cursed`) | | Most losing nights in a row. Has tried turning their chair round. | `ladder`: with a black cat |
| Food Gremlin (`the-vacuum`) | | Most spent on food, all time. Came for the pizza, stayed for the pizza. | `gremlin` |
| Part of the Furniture (`the-grinder`) | | Most nights played. Their post gets delivered here now. | `chair`: with their post on it |
| Cardiac Episode (`the-maniac`) | | | `jolt`: a heart and two paddles |

### Small lines

| Today | New |
|---|---|
| +£X over runner-up, +£X ahead | £X ahead |
| 4 Dec 2026 session | on 4 Dec 2026 |
| tied — NAME biggest profit | tied, but NAME's won more |
| 7 Sessions | 7 Nights |
| Minimum 3 sessions. | Minimum 3 nights. |
| min 2 nights to lead (Season race) | play 2 nights to qualify |
| Board columns: ROI, Total Invested, Sessions, Max Swing | Return, Bought In, Nights, Swing |

About 44 other places in the app still say "session". Change those to "night" in the same release, so there's
one word for it. "Past Sessions" is a page's name: ask before renaming it.

### Other big cards

- **Season race:** `flag`, a chequered flag, in place of the small boxed trophy.
- **Season champions:** `belt`, a champion's belt with a spade on it. The section heading keeps its trophy.
- **Leaderboards heading:** the picture of whichever award is open.
- The spade on the Me card is a pattern, not an icon. Leave it.

The £ bucket was Toby's own pick (`src/components/icons/PotBucket.tsx` says why). Toby's been told it's
replaced, and that it can stay.

**Not decided, only an idea:** "Biggest Pot" is on Stats twice, as a tile and as record 01 in the Hall of
Records. The record could become "Fullest Table", the most players in one night.

## Pictures and words together

- **Back to front:** the tile, the picture, the words. The words have a soft dark edge of their own.
- **Tiles:** the picture sits bottom right, up to 61% of the width and 132px. It fades out under the words.
  How far depends on how long the number and small print are, so short words leave the whole picture clear.
- **Award cards:** top right, 47% of the width. The title gets 64% and the quote 61%.
- **Leaderboards:** 42% of the width on a phone. The title gets 69% and the description 67%.
- Small print is a little brighter than today: white at 78% on tiles, 72% on award quotes.

**Measured** at 320, 360, 375, 412, 768, 1280 and 1440 wide, with the longest text likely ("£12,345.67",
"Wednesday", "28 Nov 2026, 10 players"). Every word passes: 4.5 to 1 for small text, 3 to 1 for large.
Hide the bottom bar before measuring, or it's counted as part of the tile.

**Still to fix when building:** at 320 only, three long lines are cut short: "tied with NAME & NAME",
"tied, but NAME's won more", and a date with "10 players". Let them wrap.

**Not checked:** a real phone.

## Better pictures: ComfyUI on Toby's computer

Installed with Toby's yes on 23 December, and far better than the drawings here.

- **Where:** `E:\ComfyUI`, the official Windows build, version 0.49.0. It listens only on this computer and nothing
  is sent out. Deleting the folder removes it all, model included.
- **The computer:** an RTX 3090 Ti with 24 GB. A picture takes about 10 seconds at 1024 by 1024.
- **Start it** from `E:\ComfyUI\ComfyUI_windows_portable` (stop it when finished, as it holds about 20 GB of the
  graphics card's memory):
  `python_embeded\python.exe -s ComfyUI\main.py --windows-standalone-build --disable-auto-launch --disable-api-nodes --listen 127.0.0.1 --port 8188`
- **Model: Ming-Image-0.2-Design** (MIT licence), the three files from `Comfy-Org/Ming-Image` on Hugging Face. Its
  backgrounds really are see-through when the prompt starts with "RGBA, 4-channel, transparent background".
  12 steps, CFG 1, euler and simple. ComfyUI's guide:
  https://docs.comfy.org/tutorials/image/ming-image/ming-image-0-1-design
- **Scripts here:** `make.py` holds every picture's description and the looks, and asks ComfyUI for them. `finish.py`
  cleans the edges, trims and shrinks. `compare.py` lays them side by side on the tiles' colours.
- **Ruled out for their licences.** Qwen-Image-2.1: "research or evaluation purposes only". MiniMax-H3-Image: not
  licensed for the UK. FLUX.3 klein: needs an account and its own terms.
- **If Ming can't manage one:** MOSS-Image (Apache 2.0), with BiRefNet-V2 (MIT) to cut out the background. Ask
  Toby before downloading either.

**Learnt so far**

- Don't mention coloured light at all. "Rim light" painted the side of a pizza box pink and gave a wallet a metal
  frame, and "glow" left coloured smudges beside things.
- Say "3D render", never "icon", or it puts everything on a rounded square like an app button.
- About one picture in ten comes back with a solid background. Make two or three of each and pick.
- Always say the player is a middle-aged adult. Left to itself it drew a child, which is wrong for a poker app.
- Ask for "invented banknotes with a large plain £ sign", or it draws American dollars. Never copy real notes.
- Every picture needs checking by eye: number of cards, fingers, spelling, the right suits.

**Two looks went to Toby on 23 December:** glossy 3D and realistic photo, ten pictures each, on the app's real tiles.
The answer: "Go with whatever you think looks best. If it doesn't quite fit the design language of the app redo it".

So it's **glossy 3D, tied to the app's neon**, and that answer covers how it looks. Pushing still needs a "push it".

- `make.py neon 1024 1,2 <names>` makes them in one house style: a stylised 3D render, like a hero item in a good
  mobile game. The gremlin and the heart were redone because one was too gritty and the other looked like an emoji.
- `finish.py neon name=neon-<seed>` then lights every one the same way: a neon edge along the right and top in the tile's
  own colour, a hint of it in the shadows, and a soft glow behind. That's what makes them belong to the app. Add `!` if
  the picture runs off the right-hand edge (`sleeve`) or `_` if it runs off the bottom (`shades`).
- `parts.py seats`, `stamps`, `chip 1` and `moth` put separately made parts together: exactly 2 to 10 chairs round a
  table, 0 to 10 chips on a loyalty card, one clean chip for the "Usual night" stacks, and a wallet with the paper
  taken out.
- `small.py <project folder>` runs after it and makes `public/pictures/small`, the lighter copies tiles and badges use
  (`<Picture small>`). A test fails if one's missing.
- `export.py neon <project folder>` saves them all as small WebP files and writes their sizes down. It also saves PNG copies of
  the eight award pictures, because the pictures people share to WhatsApp are drawn by the server, which can't show WebP.
- The full-size originals are in `E:\ComfyUI\ComfyUI_windows_portable\ComfyUI\output\tiles`, named by look, picture and seed.

**Picked, by seed (all in the `neon` look):** safe 2, lamp 2, shades 3_, summit 2, moth 2 (then `parts.py moth`), pizza 1,
hourglass 1, sleeve 2!, house 1, gremlin 2, heap 1, aces 2, notes 2, printer 2, pit 2, chair 1, jolt 2, flag 2, belt 2,
slots 2, hedge 2, loaf 2, heater 2, patch 1, lazarus 4, iced 1, ladder 2. Parts: table 2, seatfront 2, seatback 2, chip 1,
chipface 2, card 2.

**Measured** on the finished pages: 1,582 words at seven widths, 320 to 1440, with the longest text likely. All pass. Wait
until the page has stopped moving before measuring, or the photo is of the wrong card.

**In the app:** `src/components/Picture.tsx` shows one, `src/lib/pictures.ts` knows their names, and the layouts and fades
are in `src/app/globals.css` (`.tile-picture`, `.award-picture`, `.plaque-picture`, `.belt-picture`, `.prize-picture`, `.chip-rack`). The
badges and yearly awards came later, in the same look: `docs/handoff/badges-awards/README.md`. A test
checks that every file exists at its stated size. A changed picture needs a new name, or phones can show the old one for an hour or more.

## Drawing rules

- Light from the top left. Shades of the tile's own colour, white and near-black, with real colour only where
  the object needs it: red hearts, pizza, green felt. Gold is for winners.
- Nothing may stick out of the picture's own box, because the fade cuts it off.
- They may move once as they come into view, and not at all with animations turned off. Never animate a blur.

## Where the code is

`src/components/StatTile.tsx`, used by `src/components/home/HeadlineStats.tsx`, `src/app/stats/StatsClient.tsx`,
`src/app/games/GamesClient.tsx` and `src/app/profile/[player]/ProfileClient.tsx`. Award cards:
`src/components/home/SuperlativesMarquee.tsx`. Also `src/components/home/SeasonRace.tsx`,
`src/components/SeasonChampions.tsx` and `src/app/leaderboards/page.tsx`. Nothing else has a corner icon.
