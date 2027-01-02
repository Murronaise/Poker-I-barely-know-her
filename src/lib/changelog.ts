import type { ChangelogEntry } from "./changelog-view";

// Most recent first.
export const changelog: ChangelogEntry[] = [
  {
    version: "2.12.242",
    date: "January 2, 2027",
    summary: "The hand helper counts a full table",
    items: [
      { type: "fix", category: "Live table", text: "The hand helper works out your chance against up to 10 others. It used to stop at 8, so ten at the table came out wrong" },
      { type: "fix", category: "Live table", text: "New hand keeps the number of other players you've set, until you change it" },
    ],
  },
  {
    version: "2.12.241",
    date: "January 2, 2027",
    summary: "Buttons that work again while you follow a game",
    items: [
      { type: "fix", category: "Live table", text: "Ask for a rebuy, Count or swap, Hand helper and Omaha rules can be tapped again on a player's phone" },
    ],
  },
  {
    version: "2.12.240",
    date: "January 2, 2027",
    summary: "Say a game was a test when you end it",
    items: [
      { type: "feature", category: "Live table", text: "End game has an It was a test button for the host. It ends the game without counting the chips, and nothing is saved: no results, stats or money owed" },
      { type: "improvement", category: "Live table", text: "It works for points nights and tournaments too. In a tournament it's under More. You can look back at the game in Test games" },
    ],
  },
  {
    version: "2.12.239",
    date: "January 2, 2027",
    summary: "A sharper clock on the TV",
    items: [
      { type: "improvement", category: "TV", text: "The glowing clock and the table on the TV are sharper, with more of the fine detail in the glass" },
    ],
  },
  {
    version: "2.12.238",
    date: "January 2, 2027",
    summary: "The TV has the new look too",
    items: [
      { type: "improvement", category: "TV", text: "A TV connected with the five cards now has the glowing clock, with the blinds on the plate under it and everybody's faces beside it" },
      { type: "improvement", category: "TV", text: "Somebody who's out stays in their place, goes dark and says Out. Cashing out early says what they took" },
      { type: "improvement", category: "TV", text: "Between games the clock shows what time the next one starts, and the winner gets the gold cup with their photo over it" },
    ],
  },
  {
    version: "2.12.237",
    date: "January 2, 2027",
    summary: "Rounder starting chips",
    items: [
      { type: "improvement", category: "Live table", text: "Chips to hand out gives 10 white, 20 red and 10 green for the usual £25, with the rest in blue and black" },
    ],
  },
  {
    version: "2.12.236",
    date: "January 2, 2027",
    summary: "Swap chips, and more small chips to start",
    items: [
      { type: "feature", category: "Live table", text: "Swap chips is under More for the host. Pick anybody at the table, yourself included, put in what they're handing over, and it suggests an even mix back" },
      { type: "improvement", category: "Live table", text: "Chips to hand out looks at the blinds as well as the buy-in, so everybody starts with more small chips and they last as the blinds go up" },
      { type: "improvement", category: "Live table", text: "The button on a player's phone says Count or swap, so swapping chips isn't hidden" },
    ],
  },
  {
    version: "2.12.235",
    date: "January 2, 2027",
    summary: "Money put right",
    items: [
      { type: "fix", category: "Games", text: "What a one-night guest has to settle now includes their food" },
      { type: "fix", category: "Live table", text: "Splitting a food bill again replaces the first split, so correcting it doesn't count it twice. It says what the food comes to for the night" },
      { type: "improvement", category: "Live table", text: "Counting up says you can share out a gap once everybody has an amount" },
    ],
  },
  {
    version: "2.12.234",
    date: "January 2, 2027",
    summary: "Clearer for anyone new",
    items: [
      { type: "improvement", category: "Games", text: "Each box says who won, so nobody takes their winnings for the pot" },
      { type: "improvement", category: "Live table", text: "Pot is now Buy-ins, Food is now Split food, and the code in More says it's for following on a phone" },
      { type: "improvement", category: "Live table", text: "Split food starts with what each person had, because some spend half what others do. Splitting one bill evenly is the second choice" },
      { type: "improvement", category: "New night", text: "Take somebody out by accident and you can undo it. What you've picked has a tick, and you can invite somebody from the list of players" },
      { type: "improvement", category: "Players", text: "A player's nights say 4th of 6, and their points say what they're for" },
      { type: "improvement", category: "Hand helper", text: "The first three spaces say Flop 1, 2 and 3" },
      { type: "fix", category: "App", text: "Short trophies line up in lists, long names fit, and Share keeps its word on small phones" },
    ],
  },
  {
    version: "2.12.233",
    date: "January 2, 2027",
    summary: "No more old-looking pages",
    items: [
      { type: "fix", category: "App", text: "Losing signal for a moment could show a page in the old style, kept on your phone from before. If you see \"New version available\", tap Refresh" },
      { type: "fix", category: "App", text: "Icons and table pictures still show when there's no signal" },
    ],
  },
  {
    version: "2.12.232",
    date: "January 2, 2027",
    summary: "Swipe through the trophies, and tap one to see it big",
    items: [
      { type: "improvement", category: "Leaderboards", text: "Swipe anywhere, trophy included, to go to the next board. Tap the trophy to see it full screen, and drag it there to turn it round" },
    ],
  },
  {
    version: "2.12.231",
    date: "January 2, 2027",
    summary: "Leaderboards stays put when you drag",
    items: [
      { type: "fix", category: "Leaderboards", text: "Dragging sideways no longer pulls the whole screen with it. Drag the trophy to turn it, or swipe the list below for the next board" },
    ],
  },
  {
    version: "2.12.230",
    date: "January 2, 2027",
    summary: "Guides in four groups, and six new ones",
    items: [
      { type: "improvement", category: "How it works", text: "The guides are in four groups: Learn poker, Your night, Be the host and Mix it up. Tap one and its guides are dealt onto the table" },
      { type: "feature", category: "How it works", text: "New guides for how to bet, side pots, splitting the food, fixing a mistake, points nights and bomb pots. Hold'em has its own card on the table too" },
    ],
  },
  {
    version: "2.12.229",
    date: "January 2, 2027",
    summary: "Lessons you tap through",
    items: [
      { type: "improvement", category: "How it works", text: "Every lesson is now a film of a phone doing it, one step and one line at a time. It waits for your tap before it goes on, and the finer points are behind More about this" },
      { type: "improvement", category: "Players", text: "Your card, and everybody else's, rocks from side to side once when you open the page, so you can see it turns" },
    ],
  },
  {
    version: "2.12.228",
    date: "January 2, 2027",
    summary: "Doors that open, trophies that turn",
    items: [
      { type: "feature", category: "How it works", text: "Thirteen short lessons, dealt onto a card table. Tap one to watch it being done, with the steps underneath" },
      { type: "feature", category: "Design", text: "The vault door opens when you log in, and a night's box slides out when you tap it" },
      { type: "improvement", category: "Design", text: "Going from one tab to the next turns you round the room" },
      { type: "improvement", category: "Achievements", text: "Trophies and leaderboard objects turn round when you open them. Drag one to turn it yourself" },
      { type: "improvement", category: "Stats", text: "Rivals, Stats and player pages have the same chips as Home" },
      { type: "fix", category: "Polls", text: "Slide the dates at the top to see the next weekend" },
      { type: "fix", category: "Achievements", text: "The list of what you earned on a night has the new pictures" },
    ],
  },
  {
    version: "2.12.227",
    date: "January 1, 2027",
    summary: "Inside the vault: a whole new look",
    items: [
      { type: "feature", category: "Design", text: "Every page has been rebuilt to look like the inside of a vault, with new pictures, trophies, lettering and buttons. Your nights, money and votes are all as they were" },
      { type: "feature", category: "Hand Helper", text: "New cards and a new layout. Hold to look at your cards and let go to hide them, or tap to keep them showing. When they're hidden, so are your chances, so you can leave your phone on the table" },
      { type: "feature", category: "Live table", text: "Watching from your phone puts you in your own chair, with everybody else round the table" },
      { type: "feature", category: "Games", text: "Each year has a new story to play, from the biggest pot to who ate the most" },
      { type: "improvement", category: "Live table", text: "The TV has a new room with everybody's faces, the clock and the blinds big enough to read from the sofa" },
      { type: "improvement", category: "Polls", text: "Slide the bolt to say if you're in, or tap a word" },
      { type: "improvement", category: "Games", text: "Edit, Delete and Mark everyone as not paid are under the three dots on a past night", adminOnly: true },
    ],
  },
  {
    version: "2.12.226",
    date: "January 1, 2027",
    summary: "Nothing in the way when you log in",
    items: [
      { type: "fix", category: "Account", text: "The card about putting the app on your home screen no longer covers the boxes when you log in, sign up or reset your password" },
    ],
  },
  {
    version: "2.12.225",
    date: "December 30, 2026",
    summary: "Try out rebuy requests",
    items: [
      { type: "feature", category: "Admin", text: "Test games: open the \"...\" menu and tap Pretend somebody wants chips, to see a rebuy request come in and answer it on your own", adminOnly: true },
    ],
  },
  {
    version: "2.12.224",
    date: "December 30, 2026",
    summary: "A tidy-up behind the scenes",
    items: [
      { type: "improvement", category: "Admin", text: "Cleared out old code that nothing used any more. Everything looks and works as it did", adminOnly: true },
    ],
  },
  {
    version: "2.12.223",
    date: "December 24, 2026",
    summary: "Room for more than one group",
    items: [
      { type: "feature", category: "Account", text: "Your groups, on Me: see which poker groups you're in, and join a friend's with their link or code. Each group's nights and money are kept apart" },
      { type: "feature", category: "Admin", text: "Group settings: your group's name, where you play, your usual buy-in and blinds, and which nights you play", adminOnly: true },
      { type: "feature", category: "Admin", text: "People: see who's in the group, say yes to somebody joining, and make somebody a co-host", adminOnly: true },
    ],
  },
  {
    version: "2.12.222",
    date: "December 24, 2026",
    summary: "New pictures for the group chat",
    items: [
      { type: "improvement", category: "Sharing", text: "The pictures you send to WhatsApp are 3D now: a night's results, and the year's podium with the top three stood on stacks of chips" },
      { type: "improvement", category: "Sharing", text: "Winner winner has its chicken dinner, and a crown for whoever took the most", adminOnly: true },
      { type: "improvement", category: "Polls", text: "A link to the vote shows a new picture: every date fills up with chips as people say yes, and says how many more it needs" },
      { type: "improvement", category: "Polls", text: "The picture for the vote is ready much sooner after you tap Remind on WhatsApp", adminOnly: true },
      { type: "fix", category: "Account", text: "Saving your Monzo or PayPal name works again" },
    ],
  },
  {
    version: "2.12.221",
    date: "December 24, 2026",
    summary: "Photos, blinds alerts and nights with no signal",
    items: [
      { type: "feature", category: "Games", text: "Photos from the night: add yours on the night's page and swipe through everyone's. Only people who are logged in can see them, and where a photo was taken is wiped off before it leaves your phone" },
      { type: "feature", category: "Live table", text: "Tell me when the blinds go up: turn it on while you're watching a game and your phone buzzes, even when it's locked. The blinds, when they change and what's next stay on your lock screen" },
      { type: "feature", category: "Live table", text: "The blinds can be called out loud, with a warning at one minute. Turn it on in Sound settings" },
      { type: "feature", category: "Live table", text: "Run a night with no signal. You can start a game, play it, close the app and end it without a connection, and it saves when you're back online", adminOnly: true },
      { type: "feature", category: "Games", text: "Add an old night: type in a night from before the app, and it counts towards everybody's stats", adminOnly: true },
      { type: "feature", category: "Games", text: "Pay each other instead: under Payments, see the fewest payments that square a night if players pay each other and not you", adminOnly: true },
      { type: "feature", category: "New game", text: "Tournaments can have antes, and one top-up each at the break", adminOnly: true },
      { type: "fix", category: "Live table", text: "On tournament and points nights, the sound settings no longer open behind the top of the screen" },
      { type: "fix", category: "Live table", text: "Bad signal can no longer send you from your own table to the watch page", adminOnly: true },
    ],
  },
  {
    version: "2.12.220",
    date: "December 24, 2026",
    summary: "Tournament nights",
    items: [
      { type: "feature", category: "Live table", text: "Tournament nights: everyone pays to enter and starts with the same chips, and the last one with any left wins. There are bounties for knocking people out, and you can buy back in early on" },
      { type: "feature", category: "Live table", text: "In a tournament, your own phone shows the clock, who you've knocked out, whether you've got enough chips, and how far off the prizes are" },
      { type: "feature", category: "New game", text: "Pick Tournament on New game, then say how long you've got. The blinds, prizes and places are worked out for you", adminOnly: true },
      { type: "feature", category: "Leaderboards", text: "Silverware, a new board for tournament wins. It turns up after the first one" },
      { type: "improvement", category: "Leaderboards", text: "On a tournament night, Top of the League goes by where you finished, not what you won" },
    ],
  },
  {
    version: "2.12.219",
    date: "December 24, 2026",
    summary: "Blinds that step up",
    items: [
      { type: "feature", category: "New game", text: "Blinds can go up by the same amount each time: 10p/20p, 20p/40p, 30p/60p, 40p/80p, 50p/£1. Pick Step up under Blind schedule", adminOnly: true },
      { type: "improvement", category: "New game", text: "Adding a level to your own list of blinds carries on the pattern, instead of always doubling", adminOnly: true },
    ],
  },
  {
    version: "2.12.218",
    date: "December 24, 2026",
    summary: "Points nights, and a fresh front page for the news",
    items: [
      { type: "feature", category: "Games", text: "Points nights: play for nothing but pride. Everyone gets the same chips, nobody owes anybody, and it counts towards Top of the League. The Rich List doesn't move." },
      { type: "feature", category: "Games", text: "Pick Points when you set up a game. The table has the blind clock, who's still in, a guess at when you'll be done and a chip count at the end, with no pounds anywhere.", adminOnly: true },
      { type: "improvement", category: "Games", text: "The host's buttons on Games and Players no longer push the page down as they arrive.", adminOnly: true },
      { type: "fix", category: "Polls", text: "New Year's Eve now counts as part of the first weekend in January, so the Monday reminder leaves you alone if you've said yes to it." },
      { type: "improvement", category: "Games", text: "A night's page opens with who won and how much, and Payments says who's paid instead of who owed." },
      { type: "improvement", category: "Live table", text: "When a night ends, the big screen and anyone watching on their phone see who won and by how much." },
      { type: "fix", category: "Live table", text: "On smaller phones, names and the clock are no longer cut short on the live table or when counting up.", adminOnly: true },
      { type: "improvement", category: "Live table", text: "Counting your chips is much easier: big buttons, one row for each colour, and your total always in view. Swapping chips with the host works the same way." },
      { type: "fix", category: "Live table", text: "If the host has changed what the chips are worth, your own count uses the new values too." },
      { type: "improvement", category: "Live table", text: "Count chips goes round the table one player at a time, and tells you what's still missing as you go.", adminOnly: true },
      { type: "improvement", category: "Live table", text: "When seats are drawn, your phone shows the whole table with everyone in their place, instead of a list." },
      { type: "improvement", category: "Live table", text: "Watching a game on your phone? There's a card for your own seat now: what you're in for, and big buttons to ask for a rebuy, count your chips or check your hand." },
      { type: "improvement", category: "Admin", adminOnly: true, text: "After a game, the jobs still to do come first as big buttons, and finished ones shrink to a tick. Your private notes have moved below the results." },
      { type: "improvement", category: "Games", text: "A night's story has faces and plainer words: who was first out, who rebought the most and who came back from the biggest hole." },
      { type: "improvement", category: "Polls", text: "Tap a night to see a chair for everyone who's in, and how many empty ones are left before there's a game." },
      { type: "improvement", category: "Live table", adminOnly: true, text: "When the chips don't add up, sharing out the gap fits on one screen: everyone or just the winners, with old and new results side by side." },
      { type: "improvement", category: "Live table", adminOnly: true, text: "Adding a player, putting the blinds up and fixing a mistake all read more simply, with bigger buttons." },
      { type: "improvement", category: "Payments", text: "Owe for more than one night? The Me page has one button to pay the lot, instead of one for every night." },
      { type: "fix", category: "Install", text: "The steps for getting the app and its alerts sent you to \"Account\". That page is called Me, and now they say so." },
      { type: "feature", category: "Payments", adminOnly: true, text: "Who Owes You: everyone who still owes you, added up across every night. Remind them on WhatsApp, or tick off all their nights in one tap. It's on Admin, and Home's Still to settle card opens it." },
      { type: "improvement", category: "Admin", adminOnly: true, text: "Admin, Pay winners and Add a player are easier to read, with bigger buttons and less shouting in capitals." },
      { type: "fix", category: "Payments", text: "If you owe for more than one night, the payment reminder now opens Me, where one button pays the lot. It used to open your oldest night, which only asked for that one." },
      { type: "fix", category: "Polls", text: "Toby's reminder to vote no longer goes to anyone who's already said no to every date." },
      { type: "improvement", category: "Live table", text: "Side bets are easier to use on a phone, and the winner of each one is a single tap on their photo." },
      { type: "fix", category: "Games", text: "On an iPhone, tapping the search box in Past Nights or a box in the blind schedule no longer zooms the page in." },
      { type: "improvement", category: "Live table", adminOnly: true, text: "Changing what chips are worth is one line per chip: tap the chip itself to change its colour. The new game page is in plainer words." },
      { type: "fix", category: "Reliability", text: "If the app can't reach its records for a moment, your phone's poker calendar keeps its nights, and nobody gets a badge or personal best alert by mistake." },
      { type: "feature", adminOnly: true, category: "Live table", text: "If two phones change the same table, you can now keep both sets of changes in one tap. If they changed the same person, you see both versions side by side and pick." },
      { type: "improvement", adminOnly: true, category: "Games", text: "Editing a past night has been rebuilt: bigger boxes, everyone's profit as you type, and it tells you exactly how much is missing. You can type pence like 0.50 now, and it checks before throwing away changes." },
      { type: "fix", adminOnly: true, category: "Games", text: "The new game page no longer redraws itself as it opens when you've saved a set-up, and saved set-ups are easier to tap and delete." },
      { type: "fix", category: "Home", text: "The first person to open the app on New Year's Day (or at the start of a new season) no longer sees Home flicker." },
      { type: "improvement", category: "Polls", text: "When a night locks in with four players, the alert names all four." },
      { type: "improvement", category: "Speed", text: "Me, Games and your own profile no longer shuffle down as they finish loading." },
      { type: "fix", category: "Recap", text: "The end of season alert says who won, not who \"leads\"." },
      { type: "improvement", category: "Payments", text: "Paying winners works as well with Monzo as it does with PayPal, and the alert says which one to check.", adminOnly: true },
      { type: "improvement", category: "Sharing", text: "Links and pictures you send to WhatsApp have a new look. A live game, a points night, a season and a pair of rivals each get a picture of their own, and big amounts fit in their boxes." },
      { type: "improvement", category: "Design", text: "Easier to read all over: bigger labels, and far fewer words in capitals." },
      { type: "fix", category: "Live table", adminOnly: true, text: "On a laptop, the list of events beside the live table no longer gets squashed out of sight." },
      { type: "improvement", category: "Live table", adminOnly: true, text: "If the signal drops as you end a night, it saves by itself when you're back, and the time you were cut off isn't added to the night." },
      { type: "fix", category: "Design", text: "Your phone's own calendars, lists and scroll bars now come out dark, to match the app." },
      { type: "fix", category: "Reliability", text: "Nobody can make a login link to the app that shows their own message, or sends you to another website afterwards." },
      { type: "improvement", category: "Reliability", text: "When something doesn't work, the app says why in plain words. No more \"Failed to fetch\": if it's your signal, it says so." },
      { type: "improvement", category: "Reliability", text: "If a page needs you to log in first, you're taken straight back to it afterwards." },
      { type: "improvement", category: "Reliability", text: "If the app's updated while you've got it open, it fetches the new version by itself instead of breaking." },
      { type: "improvement", category: "Stats", text: "The pot chart opens on the latest nights. Swipe back for the older ones." },
      { type: "fix", category: "Players", text: "On phones, when somebody last played isn't cut off any more." },
      { type: "fix", category: "Live table", adminOnly: true, text: "If two phones disagree as you end a game and you play on, the night now gets its proper length." },
      { type: "improvement", category: "Live table", adminOnly: true, text: "Ending a points night: once every chip is counted you can finish, without typing 0 for everyone else." },
      { type: "improvement", category: "Me", text: "Download my data: points nights are in there too, with where you finished and your points." },
      { type: "fix", category: "Me", text: "Download my data: a night that ran past midnight in summer now has the right date." },
      { type: "improvement", category: "Design", text: "Times are written the same way all over the app: 7:30pm, not 19:30." },
      { type: "fix", category: "Sound", text: "iPhones: sounds should carry on after a phone call or locking the screen." },
      { type: "fix", category: "Sound", text: "Sounds you missed no longer all go off at once the first time you tap." },
      { type: "fix", category: "Payments", text: "If payments can't be loaded, pages say so. Before, you could be told you're all square, or that nobody had paid." },
      { type: "fix", category: "Me", text: "Your Monzo and PayPal names only say \"Saved\" once they really are." },
      { type: "improvement", category: "Admin", adminOnly: true, text: "Merge names: tap the wrong name, then who it really is. No more typing them out." },
      { type: "improvement", category: "Admin", adminOnly: true, text: "Attendance and Who's about show everyone's photo." },
      { type: "fix", category: "Badges", text: "Clean Sweep now says it's taken back if you slip up later that year." },
      { type: "fix", category: "Live table", text: "If taking back a chip count or swap doesn't get through, the app says so." },
      { type: "fix", category: "Payments", text: "Paste the link PayPal or Monzo gives you and the app finds your name in it. Some PayPal links used to be refused, or saved wrong." },
      { type: "fix", category: "Admin", adminOnly: true, text: "A private note that didn't load says so. Before, it looked blank, and typing would have replaced it." },
      { type: "fix", category: "Admin", adminOnly: true, text: "If the app can't read your rule for locking in nights, it leaves them until the next day and tells you." },
      { type: "fix", category: "Profiles", text: "Your profile picture can be any photo on your phone, straight off the camera. Bigger ones used to be turned away." },
      { type: "fix", category: "Me", text: "Tapping outside Send feedback by accident keeps what you'd typed." },
      { type: "feature", category: "Me", text: "See what the app knows about you, who can see it, and how to take it away. It's on your Me page." },
      { type: "fix", category: "Me", text: "Deleting your account also clears your visits. They used to stay in the log for up to six months." },
      { type: "improvement", category: "Players", text: "Players without a photo get their initials straight away. They used to be fetched from another site, which was sent their name." },
      { type: "fix", category: "Reliability", text: "If you've been logged out without noticing, voting tells you. Taking a vote away used to say it had worked." },
      { type: "fix", category: "Admin", text: "The same goes for unticking a payment, resetting a night's payments, restoring a night and removing a side bet.", adminOnly: true },
      { type: "fix", category: "Reliability", text: "Coming back to the app after a while brings the page up to date. It could still show yesterday's leaderboard, or say you were all square when you weren't." },
      { type: "fix", category: "Recap", text: "When players tie in Players of the year, everyone's named. It used to pick one of them." },
      { type: "improvement", category: "Speed", text: "Me loads your balance once, not twice." },
      { type: "fix", category: "Me", text: "Signing up with an email that already has an account says so. It used to tell you to wait for an email that never came." },
      { type: "improvement", category: "Notifications", text: "Alerts say \"badge\" and \"nights\", like the rest of the app." },
      { type: "fix", category: "Admin", text: "If deleting a night doesn't get through, it stays put. It used to vanish from that phone only, and a night put back from another phone stayed hidden there.", adminOnly: true },
      { type: "fix", category: "Admin", text: "If you've been logged out, adding a player, editing a night, clearing a note or discarding a leftover game says so instead of looking like it worked.", adminOnly: true },
      { type: "fix", category: "Profiles", text: "In a running balance, nights you're owed for are green and nights you owe for are red. They were all one colour." },
      { type: "fix", category: "Admin", text: "Attendance picks the day that brings the most people out. It was picking the day you'd played most often.", adminOnly: true },
      { type: "improvement", category: "Admin", text: "Co-hosts shows faces.", adminOnly: true },
      { type: "fix", category: "New game", text: "Blinds and buy-ins read as money, like 0.10, and you can clear a box or type 0.50 without the 0 getting in the way.", adminOnly: true },
      { type: "fix", category: "New game", text: "A game can't start with a small blind of £0.", adminOnly: true },
      { type: "fix", category: "Live table", text: "Typing 1,250 or £20 for an amount is read as you meant it. 1,250 used to turn into £1.25.", adminOnly: true },
      { type: "improvement", category: "Speed", text: "Pictures on tiles and badges are about a third lighter, so Stats, Games and profiles fill in sooner." },
      { type: "improvement", category: "Speed", text: "Home's big picture appears about a second sooner on a slow connection, and the login page's is quicker too." },
      { type: "fix", category: "Payments", text: "On a night's Payments tab, only the host sees links to pay the winners. Everyone else pays the host, as always." },
      { type: "fix", category: "Calendar", text: "A night you've played no longer shows up twice in your phone's calendar." },
      { type: "improvement", category: "Recap", text: "The year in review and Rivals have a fresh look, and the recap counts points nights too." },
      { type: "improvement", category: "Admin", adminOnly: true, text: "Pay winners shows everyone's photo, and Attendance counts points nights, so nobody who came to one looks like they've drifted away." },
      { type: "improvement", category: "Stats", text: "Record nights: the best, the longest, the biggest pot and the smallest, all in one place." },
      { type: "improvement", category: "Profiles", text: "Anyone who hasn't played yet gets a seat waiting for them, instead of a page of zeros." },
      { type: "improvement", category: "What's New", text: "This page has been rewritten to be easier to read, and it opens faster. The latest news is already open, and older news loads when you ask for it." },
      { type: "improvement", category: "Admin", text: "Admin tools are in plain words now: Locking in nights, Merge names, Who's about and Leftover games.", adminOnly: true },
    ],
  },
  {
    version: "2.12.217",
    date: "December 24, 2026",
    summary: "Watch it unfold, and new tools for the table",
    items: [
      { type: "feature", category: "Leaderboards", text: "Watch the standings unfold, night by night. Everyone slides up and down the table as the money moves. It's on The Rich List, for all time or one season." },
      { type: "feature", category: "Leaderboards", text: "Top of the League: a point for turning up, and one for everyone you finish above. It's the same for a small night as a big one." },
      { type: "feature", category: "Leaderboards", text: "Meter's Running: a new board for who makes the most for every hour played. You need three timed nights to get on it." },
      { type: "feature", category: "Live table", text: "Shot clock, for when somebody's taking all night. Tap it when they've acted and it starts again for the next player.", adminOnly: true },
      { type: "feature", category: "Live table", text: "Split the food: type the bill, tap who ate, and it's shared out to the penny.", adminOnly: true },
      { type: "feature", category: "Live table", text: "A code to scan at the table, so everyone can open the live game on their own phone.", adminOnly: true },
      { type: "feature", category: "Live table", text: "Bomb pots: pick how often, and the table tells you when one's due.", adminOnly: true },
      { type: "feature", category: "Live table", text: "If the chips don't add up and nobody can find out why, you can share the difference by who won most, as well as evenly.", adminOnly: true },
      { type: "improvement", category: "Live table", text: "The table's ••• menu is sorted into groups, and it's on computers and tablets too.", adminOnly: true },
      { type: "improvement", category: "Live table", text: "Table Audit shows the average stack of everyone still in.", adminOnly: true },
      { type: "fix", category: "Polls", text: "Polls and balances keep working however many answers and payments build up over the years." },
      { type: "fix", category: "Polls", text: "Changing your answer always saves, even if you'd already answered on another phone or a host had put you down." },
      { type: "fix", category: "Live table", text: "Logging in from a link to the live game takes you back to the game, instead of Home." },
    ],
  },
  {
    version: "2.12.216",
    date: "December 24, 2026",
    summary: "Proper poker chips",
    items: [
      { type: "improvement", category: "Design", text: "The graphs are stacked with real-looking poker chips now, and each stack stops exactly at its amount. If you're down, yours hangs underneath and shows its bottom chip." },
      { type: "improvement", category: "Design", text: "The blind clock and the pots on past nights use the same chips." },
      { type: "improvement", category: "Design", text: "The log-in page opens onto the poker room, right across the screen. The pictures on Players, Game nights, Polls, Stats and empty lists are bigger too." },
    ],
  },
  {
    version: "2.12.215",
    date: "December 23, 2026",
    summary: "New pictures round the app",
    items: [
      { type: "feature", category: "Design", text: "Home's next game card is set in the basement now. It's dressed for Christmas, and it changes for New Year, summer and Halloween." },
      { type: "improvement", category: "Design", text: "Players, Game nights, Polls and Stats each have a picture at the top, and there's a half-open door on the log-in page." },
      { type: "improvement", category: "Design", text: "No signal, a missing page or a page that won't load now gets a proper picture, and says plainly what to do." },
      { type: "improvement", category: "Design", text: "Empty lists have a picture too, and tell you what fills them." },
    ],
  },
  {
    version: "2.12.214",
    date: "December 23, 2026",
    summary: "The game on your TV",
    items: [
      { type: "feature", category: "Share to TV", text: "Put the game on a TV. Open the site's address with /tv on the end in the TV's web browser and it deals five cards. Tap the same five in Show on TV, in the ••• menu, or point your camera at the big card.", adminOnly: true },
      { type: "feature", category: "Share to TV", text: "The TV shows the clock, the blinds, the pot and everyone's face. It makes a moment of the blinds going up, someone going out and the winner.", adminOnly: true },
      { type: "feature", category: "Share to TV", text: "Between games it shows the next night and who's in. It stays connected until you press Forget this TV.", adminOnly: true },
    ],
  },
  {
    version: "2.12.213",
    date: "December 23, 2026",
    summary: "Rebuys from your phone",
    items: [
      { type: "feature", category: "Live table", text: "Out of chips? Tap Ask for a rebuy on the page you watch the game on. It pops up on the host's phone, and goes on your buy-in once they say yes." },
      { type: "feature", category: "Live table", text: "When a player asks for a rebuy, it shows at the top of the table with one button to give it. If they'd gone bust, that puts them back in.", adminOnly: true },
      { type: "feature", category: "Live table", text: "Side pots, in the ••• menu: put in what each player has bet, tap who won, and it says how much to push to whom.", adminOnly: true },
      { type: "feature", category: "Live table", text: "Chips to hand out says how many of each colour make a buy-in. It's in the ••• menu, and under the buy-in when you set up a new game.", adminOnly: true },
      { type: "feature", category: "Notifications", text: "If you forget to end a game, you'll get a reminder the next morning.", adminOnly: true },
    ],
  },
  {
    version: "2.12.212",
    date: "December 23, 2026",
    summary: "A quicker app",
    items: [
      { type: "improvement", category: "Speed", text: "Pages show their words, faces and numbers as soon as they arrive, instead of staying blank while the rest of the app loads." },
      { type: "improvement", category: "Home", text: "The next game is there straight away, and the page keeps still. Your own card used to turn up late and push everything down under your thumb." },
      { type: "improvement", category: "Speed", text: "Scrolling is smoother, and your phone has much less to do while the app's just sitting open, so it should be kinder to your battery." },
      { type: "fix", category: "Live table", text: "If players tie for first or last, the box that ends the game says how many, instead of naming one of them.", adminOnly: true },
    ],
  },
  {
    version: "2.12.211",
    date: "December 23, 2026",
    summary: "Swipe through the leaderboards",
    items: [
      { type: "feature", category: "Leaderboards", text: "Pick a leaderboard and the list slides to put it in the middle, so the ones either side are always there to tap. You can also swipe the board itself, or use the buttons underneath." },
      { type: "improvement", category: "Leaderboards", text: "Changing board is instant now, and Back takes you straight out instead of through every board you looked at." },
      { type: "improvement", category: "Home", text: "Your card on Home shows where you stand, like \"2nd of 9 · £15.61 behind Toby\"." },
      { type: "improvement", category: "Polls", text: "The next game on Home says who's in and goes straight to the calendar, even if you haven't logged in." },
      { type: "fix", category: "Polls", text: "Tapping Yes a second time no longer takes your answer away. There's a separate button for that." },
      { type: "improvement", category: "Me", text: "Tap the little camera on your photo to change it." },
      { type: "improvement", category: "Design", text: "Small links and close buttons are easier to hit with a thumb." },
      { type: "fix", category: "Design", text: "Links to your alerts settings go to your alerts, and Back makes sense after you've logged in." },
      { type: "improvement", category: "Payments", text: "Settling up says who pays who in plain words." },
      { type: "fix", category: "Live table", text: "A double tap on Rebuy counts once, and Bust stands further away from it.", adminOnly: true },
      { type: "feature", category: "Live table", text: "Fix a mistake, in the ••• menu, goes straight to the list of everything that's happened. Tap anything to change or remove it.", adminOnly: true },
      { type: "improvement", category: "Live table", text: "Tap the clock at the bottom for the big clock and the blinds. Changing the blinds no longer stops it.", adminOnly: true },
      { type: "improvement", category: "Live table", text: "The box that ends the game shows the winner and the biggest loser before you save.", adminOnly: true },
      { type: "fix", category: "Live table", text: "Half a £25 rebuy is £12.50, not £13. The blinds fit on smaller phones, and Count chips opens on the players once your chip values are set.", adminOnly: true },
      { type: "fix", category: "Live table", text: "Show on TV only lists the ways that work. The Cast button is gone, because a phone's browser can't cast this page.", adminOnly: true },
      { type: "improvement", category: "Home", text: "You can start a new game from Home on your phone.", adminOnly: true },
    ],
  },
  {
    version: "2.12.210",
    date: "December 23, 2026",
    summary: "Quicker results to share",
    items: [
      { type: "improvement", category: "Sharing", adminOnly: true, text: "The picture for \"Share results on WhatsApp\" looks the same but is ready much sooner. It used to take about 12 seconds." },
    ],
  },
  {
    version: "2.12.209",
    date: "December 23, 2026",
    summary: "Two small tidy-ups",
    items: [
      { type: "fix", category: "Sharing", text: "The rivals picture you share puts the leader's number first. It could say \"Toby leads 3–4\"." },
      { type: "fix", category: "Design", text: "Opening a pop-up with a keyboard no longer draws a square green box round all of it." },
    ],
  },
  {
    version: "2.12.208",
    date: "December 23, 2026",
    summary: "Badges and awards to show off",
    items: [
      { type: "feature", category: "Badges", text: "Every badge has its own 3D picture, in a cabinet on each player's page. The ones you've earned stand lit up on a shelf. The rest show how close you are, like \"7 of 10 nights\"." },
      { type: "feature", category: "Badges", text: "Tap a badge to see it up close: how to earn it, when you did, and who else has it." },
      { type: "improvement", category: "Badges", text: "Eight badges have better names: Iron Stomach is now Double Figures, Centurion is Silver Jubilee, Marathon Man is Centurion, Five-Timer is High Five, Comeback Kid is Late Bloomer, The Philanthropist is Frequent Fryer, Death March is Long Walk Home, and Grand Slam is Ton Up. You earn them the same way, so nobody has lost one." },
      { type: "improvement", category: "Badges", text: "Badges you earn on a night show up with their pictures at the end of the game, and on that night's page." },
      { type: "feature", category: "Awards", text: "The yearly awards have pictures and some new jokes. Felt Collector is now Bust of the Year." },
      { type: "feature", category: "Awards", text: "Sharing a year's or a quarter's awards now sends a proper poster, with each winner's photo and prize." },
      { type: "improvement", category: "Awards", text: "Your Trophy Cabinet has a gold belt for each quarter you've won, and a cup for each year." },
      { type: "fix", category: "Sharing", text: "If you correct a result after sharing it, sharing it again now sends the new numbers. Before, it could send the old picture for up to a day." },
      { type: "improvement", category: "Sharing", text: "If your signal is slow, the share buttons get the picture ready and ask for one more tap, instead of giving up." },
    ],
  },
  {
    version: "2.12.207",
    date: "December 23, 2026",
    summary: "A few stray words",
    items: [
      { type: "fix", category: "Design", text: "Players, Rivals, Stats and the shared pictures still counted games or sessions in places. They count nights now, like everywhere else." },
    ],
  },
  {
    version: "2.12.206",
    date: "December 23, 2026",
    summary: "New pictures, clearer words",
    items: [
      { type: "feature", category: "Design", text: "The plain corner icons are gone. Every tile, award and leaderboard has its own 3D picture instead, from an open safe for the total pot to the Food Gremlin himself." },
      { type: "feature", category: "Design", text: "Some pictures show real numbers: a chair for every seat we usually fill, a stack of chips for each day we play, and a stamp on your card for every night you turn up." },
      { type: "improvement", category: "Awards", text: "Three awards have better names. Bread Winner is now Breadwinner, Mortgage Material is Second Mortgage, and The Pit is Rock Bottom. Some of the others have better jokes." },
      { type: "improvement", category: "Stats", text: "The tiles say what they mean. \"7p\" is now \"7 players\", and the small print tells you something new, like what an average night comes to." },
      { type: "improvement", category: "Design", text: "A game night is now called a night everywhere, not a session on some pages and a game on others." },
    ],
  },
  {
    version: "2.12.205",
    date: "December 23, 2026",
    summary: "Your hand, laid out in order",
    items: [
      { type: "improvement", category: "Hand Helper", text: "Your best hand is now laid out in order. What makes the hand comes first, like a pair or a three, and the rest go from low to high. A straight reads 9, 10, J, Q, K. Hand of the Night does the same." },
      { type: "improvement", category: "Hand Helper", text: "Cards that aren't part of the hand are turned face down, so three eights looks like three eights. Tap them to see what they are." },
      { type: "feature", category: "Hand Helper", text: "You can slide your own cards, or the ones on the table, into any order you like." },
      { type: "fix", category: "Hand Helper", text: "Your chance of winning no longer says 0% when a win is still possible, however unlikely. It says <1% instead." },
    ],
  },
  {
    version: "2.12.204",
    date: "December 23, 2026",
    summary: "Pick the table's look",
    items: [
      { type: "feature", category: "Live table", text: "The live table now comes in six colours, with six card backs. The host picks, and your phone and the TV follow within a few seconds." },
      { type: "feature", category: "Live table", text: "Special nights get their own table: Christmas in December, Halloween in the last week of October, and birthdays, with a party hat and a gold seat for whoever's it is." },
      { type: "improvement", category: "Live table", text: "The clock gets a yellow ring in the last minute and a red one when time's up. Names and money now sit on dark panels, so they're easy to read on every colour." },
      { type: "feature", category: "Live table", adminOnly: true, text: "To change it, tap Table look in the table's ••• menu, or Look on a tablet or computer. The table changes as you tap. The next game starts with the last look you used, and you can turn Christmas or Halloween off." },
      { type: "fix", category: "Live table", adminOnly: true, text: "The table's ••• menu is no longer cut off when only a few people are playing." },
      { type: "fix", category: "Navigation", text: "On small tablets, the bar along the top no longer runs off the side while a game is on." },
    ],
  },
  {
    version: "2.12.203",
    date: "December 23, 2026",
    summary: "Pages slide on phones",
    items: [
      { type: "feature", category: "Navigation", text: "On phones, a page you open now slides in over the last one, and going back slides it away again. The tabs along the bottom get a quicker slide. It needs iOS 18.2 or newer, or an up-to-date Chrome. If your phone has animations turned off, pages just appear, as before." },
      { type: "fix", category: "Navigation", text: "Going back to Home or a past night no longer nudges the page while the last bits load, like what you owe." },
      { type: "fix", category: "Polls", text: "The pop-up that asks you to vote after you log in now goes away when you press Back." },
      { type: "fix", category: "Admin", adminOnly: true, text: "The Outstanding Settlements card on Home no longer pushes the page down when you go back. Its figures still only show once they've been checked." },
    ],
  },
  {
    version: "2.12.202",
    date: "December 23, 2026",
    summary: "Back to where you were",
    items: [
      { type: "feature", category: "Navigation", adminOnly: true, text: "On phones, pages now slide. A page you open slides in over the last one, and Back slides it away again. It's only for hosts for now, to try on real phones before everyone gets it. It needs iOS 18.2 or newer, or an up-to-date Chrome. The live table, log-in, invites and the recap just appear, as before, and so does every page if your phone has animations turned off." },
      { type: "fix", category: "Navigation", text: "Going back to Home on a phone now takes you to where you were. Your stats used to load a moment late and push the page down, so you landed in the wrong place." },
      { type: "fix", category: "Navigation", text: "Opening the menu partway down a page and closing it again no longer moves you." },
      { type: "improvement", category: "Navigation", text: "The green marker on the bottom bar moves as soon as you tap, without waiting for the page." },
    ],
  },
  {
    version: "2.12.201",
    date: "December 23, 2026",
    summary: "Players open at the top of their page",
    items: [
      { type: "fix", category: "Players", text: "On some phones, tapping a player partway down a list opened their page partway down too. It now starts at the top. Leaderboards had the same problem, and that's fixed as well." },
    ],
  },
  {
    version: "2.12.200",
    date: "December 23, 2026",
    summary: "Can't make it after all? Just change your answer",
    items: [
      { type: "feature", category: "Polls", text: "If you pull out of a night that's locked in, Toby gets a message. Just change your answer on Polls. If it was a slip, put it back within a minute and nothing's sent." },
      { type: "feature", category: "Polls", text: "If you said maybe and someone drops out, you'll get an alert asking if you can make it. Tap it to answer. You'll need alerts turned on, and it won't come between 10pm and 8am." },
      { type: "improvement", category: "Polls", text: "If a locked-in night needs more people, Polls says so: \"Friday's locked in, needs 1 more\"." },
      { type: "feature", category: "Admin", adminOnly: true, text: "When someone pulls out of a locked-in night you get an alert, day or night: who it was, how many are left and who's been asked instead. You'll hear when someone fills the gap too." },
      { type: "feature", category: "Admin", adminOnly: true, text: "Tap that alert to see the night on Polls. If it's short, there's a button that writes a message to the WhatsApp group for you to send." },
    ],
  },
  {
    version: "2.12.199",
    date: "December 22, 2026",
    summary: "Told Toby you're in? That counts now",
    items: [
      { type: "feature", category: "Polls", text: "If you've told Toby you're coming but haven't voted, Toby can add your answer for you. It says \"told Toby\" next to your name, and there's a note under your own buttons so you can change it if it's not right." },
      { type: "feature", category: "Admin", adminOnly: true, text: "Add answers, under each weekend on Polls. It shows who's said what, with anyone still to answer at the top. Tap a name, then In, Maybe or Out. It saves as you tap, and you can undo it." },
      { type: "feature", category: "Admin", adminOnly: true, text: "You can answer for people who aren't on the app yet as well. Their answers are there when they join, and you can send their invite from the same place." },
      { type: "fix", category: "Admin", adminOnly: true, text: "On a game night, the Tonight card on Admin now lists everyone who's in, and starts the game with all of them. It used to leave out anyone without alerts turned on." },
    ],
  },
  {
    version: "2.12.198",
    date: "December 22, 2026",
    summary: "Your own way in, no password needed",
    items: [
      { type: "feature", category: "Logging in", text: "Toby can now send you your own link on WhatsApp. Tap it, turn your card over and you're in as yourself, with your past nights already there. There's no email or password to remember." },
      { type: "feature", category: "Logging in", text: "The first time you come in you get your own story: every night you've played, your best one and your closest rival. Then you can say which of the next nights you can do." },
      { type: "feature", category: "Admin", adminOnly: true, text: "Invites, on the Admin page. Pick a player or type a new name, and WhatsApp opens with their link already written. Each link works once and lasts a week, and opening it doesn't use it up, only turning the card over does. There's a button on each player's page too, for when someone changes phone." },
      { type: "improvement", category: "Logging in", text: "No password? The log-in page now takes a link from Toby. Paste his whole message in and it finds it." },
      { type: "fix", category: "Logging in", text: "iPhones should stop logging you out after a week away, or when you use both Safari and the app on your home screen." },
    ],
  },
  {
    version: "2.12.197",
    date: "December 22, 2026",
    summary: "The app's dressed for Christmas",
    items: [
      { type: "feature", category: "Design", text: "Fairy lights along the top, Santa hats on everyone's photo, and a bit of snow when you open the app that settles on the cards. The next game's date is wrapped up like a present. It all packs itself away after New Year's Day." },
      { type: "feature", category: "Leaderboards", text: "Whoever's top swaps their crown for a gold Santa hat. So does each night's winner." },
      { type: "feature", category: "Live table", text: "Cards are dealt with Christmas jumper backs at the start of a game." },
      { type: "improvement", category: "Design", text: "If you've turned animations off on your phone, nothing falls or twinkles." },
    ],
  },
  {
    version: "2.12.196",
    date: "December 22, 2026",
    summary: "The bank holiday nights that were missing",
    items: [
      { type: "fix", category: "Polls", text: "You can now vote for Sunday 3 January. Monday the 4th is a bank holiday, but the calendar was going by England's list. It uses Scotland's now." },
      { type: "improvement", category: "Polls", text: "The calendar checks itself every morning and adds any night before a bank holiday that it's missing. It never takes a night away." },
    ],
  },
  {
    version: "2.12.195",
    date: "December 22, 2026",
    summary: "Bigger text, and one name for every page",
    items: [
      { type: "improvement", category: "Design", text: "The smallest words in the app are bigger on every page, so there's less squinting at a dim poker table." },
      { type: "improvement", category: "Design", text: "Explanations are a size up too, and no longer in capitals." },
      { type: "improvement", category: "Design", text: "Rank numbers now fill their gold, silver and bronze medals." },
      { type: "improvement", category: "Navigation", text: "Every page has one name. It's always Home, Polls and Players now, never Dashboard, Rolling Poll or Roster, and it's always Log in and Log out." },
      { type: "fix", category: "Recap", text: "The yearly story no longer trips up on phones that are set to reduce motion." },
    ],
  },
  {
    version: "2.12.194",
    date: "December 22, 2026",
    summary: "Hand of the Night",
    items: [
      { type: "feature", category: "Live table", text: "The best hand of the night can now be saved. It gets a gold card on the results page with all five cards, and a gold star on the watch page and the TV." },
      { type: "feature", category: "Live table", adminOnly: true, text: "Who wins? Tap in the cards people turned over and it names the winner and why, by Omaha rules. It tells you when something only looks like a flush. It's under the three dots on the live table, and it's where you save the Hand of the Night." },
      { type: "improvement", category: "Live table", adminOnly: true, text: "On a phone, each player is now one slim row with the usual rebuy and Bust, so far more of the table fits on the screen. Tap a name for the buy-in, food, cash out and other rebuy amounts." },
      { type: "improvement", category: "Live table", adminOnly: true, text: "After a rebuy or a bust, Undo sits at the bottom of the screen for nine seconds." },
      { type: "fix", category: "Live table", text: "The watch page and the TV now show the latest thing that happened. They'd been showing the start of the night as the newest." },
      { type: "fix", category: "Games", text: "A finished game's log now says exactly what was undone, and long lines wrap instead of being cut short." },
      { type: "fix", category: "Live table", adminOnly: true, text: "Tall pop-ups on the live table no longer slide under the top bar, and on a laptop Profit and Bust are no longer pushed off the side." },
    ],
  },
  {
    version: "2.12.193",
    date: "December 22, 2026",
    summary: "How It Works, from the first vote to the final payment",
    items: [
      { type: "feature", category: "How it works", text: "The How It Works page is all new. It follows one made-up poker night in order, and you can tap the pictures: what happens at the table shows up on \"your phone\"." },
      { type: "feature", category: "How it works", text: "New to Omaha? There are a few yes or no questions to try, and a guide to what beats what." },
      { type: "fix", category: "How it works", text: "It no longer says you have to log in before you can vote. You can tap your answer first." },
    ],
  },
  {
    version: "2.12.192",
    date: "December 22, 2026",
    summary: "Find the live game, and your next one",
    items: [
      { type: "feature", category: "Live table", text: "When a game's on, a strip at the bottom of the screen takes you straight to it, whichever page you're on." },
      { type: "feature", category: "Polls", text: "Every results page now ends with the next game night, and you can vote right there. It's on the Me tab too." },
      { type: "improvement", category: "Design", text: "Questions like \"Log out?\" now look like the rest of the app and say what will happen. Logging out always asks first." },
      { type: "improvement", category: "Navigation", text: "On phones, the Players page has buttons for Leaderboards, Rivals and Stats." },
      { type: "fix", category: "Navigation", text: "Once a game's over, the Back link on its results takes you to Games, not to an empty table." },
      { type: "fix", category: "Payments", text: "What you owe, or are owed, is always shown in full." },
      { type: "fix", category: "Design", text: "The log-in card no longer covers the end of a page." },
      { type: "improvement", category: "New game", adminOnly: true, text: "Same as last time now has Start right beside it, and anyone who said yes to a locked-in night is ticked for you." },
      { type: "improvement", category: "New game", adminOnly: true, text: "A new game starts from your usual 10p/20p blinds, not the level the last night finished on." },
      { type: "fix", category: "Games", adminOnly: true, text: "Deleting a game no longer says it can't be undone. You can bring it back from Restore Games in Admin Tools." },
    ],
  },
  {
    version: "2.12.191",
    date: "December 22, 2026",
    summary: "The Hand Helper, now for everyone at the table",
    items: [
      { type: "feature", category: "Hand Helper", text: "Players can now use the Hand Helper too. Open the live game on your own phone and tap Hand Helper near the top. Your cards stay on your phone: they're never saved or sent." },
      { type: "feature", category: "Hand Helper", text: "It gives you a real chance of winning against everyone still in, and you can lower the number of players as people fold." },
      { type: "feature", category: "Hand Helper", text: "It warns you when a hand looks better than it is. In Omaha you always use exactly two of your own cards, so four hearts on the table and one in your hand isn't a flush." },
      { type: "feature", category: "Hand Helper", text: "Tap Cover to turn your cards and the answer face down, then press and hold to peek." },
      { type: "improvement", category: "Hand Helper", text: "Putting cards in takes fewer taps. Got one wrong? Tap it to change it or take it out, or use Undo." },
      { type: "improvement", category: "Hand Helper", text: "Your hand is now in plain words, like \"Full house, tens over fours\", with your own cards outlined in green." },
      { type: "fix", category: "Hand Helper", text: "The big card shown beside your finger no longer goes blank while you slide." },
    ],
  },
  {
    version: "2.12.190",
    date: "December 22, 2026",
    summary: "Vote first, log in after",
    items: [
      { type: "feature", category: "Polls", text: "You can now tap your answer for a game night before you've logged in. Log in and it's saved for you, with an Undo in case you change your mind." },
      { type: "fix", category: "Polls", text: "The Sign In card no longer covers the list of who's in while you're voting." },
      { type: "feature", category: "Live table", adminOnly: true, text: "End Game now opens one list of everyone, with what's still to count at the top. It tells you what the last player should have, and by how much the total is out if it doesn't match. Counts players have sent are on the same list, ready for your recount." },
    ],
  },
  {
    version: "2.12.189",
    date: "December 21, 2026",
    summary: "Easier voting, a clearer Home and a proper finish to game night",
    items: [
      { type: "feature", category: "Polls", text: "Polls now opens with Next Nights: the next three weekends we'd really play, with who's in and how many more are needed. Tap a night to vote. The full calendar is still underneath." },
      { type: "feature", category: "Live table", text: "The end-game screen now puts the winner's name and photo at the top once the drumroll finishes, with one big Settle Up button and the night's biggest leaderboard climbs. If two players tie for first, they share it." },
      { type: "improvement", category: "Home", text: "Home has one next-game card with the date, a countdown, who's in and a single button. If nights are level on votes, it says so." },
      { type: "improvement", category: "Leaderboards", text: "The Rich List and Money Printer showed the same thing, so they're now one board, with the podium on top and the chip chart below. Whoever's number one is still the Money Printer." },
      { type: "improvement", category: "Design", text: "Colours now mean the same thing across the app: green and red for money won and lost, gold for winners, cyan for the pot and pink for food." },
      { type: "improvement", category: "Home", text: "The season race uses gold, silver and bronze medals, matching the leaderboards." },
      { type: "fix", category: "Home", text: "On laptops, Home can now be scrolled, so the Lifetime Profit chart is no longer squashed off the bottom of the screen." },
      { type: "fix", category: "Games", text: "On laptops, a game's results and payments now show in full. On smaller screens they were being cut off with no way to scroll to them." },
      { type: "fix", category: "Games", text: "On laptops, the Past Sessions list scrolls instead of flattening every game to fit the window." },
      { type: "fix", category: "Live table", text: "On the TV screen, the pot is no longer cut short, long updates wrap onto a second line, and the clock has room around it." },
      { type: "fix", category: "Design", text: "On tablets, the Log In button no longer runs off the edge of the menu bar." },
      { type: "fix", category: "Design", text: "On very small phones, dates on the Players and Rivals pages now show in full." },
    ],
  },
  {
    version: "2.12.188",
    date: "December 21, 2026",
    summary: "Easier to read, and a few loose ends tidied",
    items: [
      { type: "improvement", category: "Design", text: "Small and faint grey text is bigger and brighter across the app, so it's easier to read at a dim poker table." },
      { type: "improvement", category: "Home", text: "On phones, Home's award cards now stop on one whole card at a time instead of drifting past half cut off." },
      { type: "improvement", category: "Design", text: "The Games and Players pages have new headers to match the rest of the app, and the pictures on the stat tiles no longer run into the numbers." },
      { type: "fix", category: "Games", text: "Average Duration and Most Active Day on the Games page are now worked out from the games we've actually played. Before, they always said 2h 45m and Friday." },
      { type: "fix", category: "Profiles", text: "The Night by Night chart no longer shows a stray scrollbar when every night already fits." },
    ],
  },
  {
    version: "2.12.187",
    date: "December 21, 2026",
    summary: "Your year in poker, as a story",
    items: [
      { type: "feature", category: "Recap", text: "The yearly recap now plays as a full-screen story: tap through the year's money, each award reveal and the final podium. Open it from the Awards Night banner on Home." },
      { type: "feature", category: "Recap", text: "Sign in and the story includes a screen about your own year: where you finished, your best night and your worst." },
      { type: "feature", category: "Recap", text: "Share the year's podium as a picture from the last screen of the story." },
    ],
  },
  {
    version: "2.12.186",
    date: "December 21, 2026",
    summary: "Safer game saving, clearer voting links and more accurate balances",
    items: [
      { type: "fix", category: "Live table", text: "Ending a game now checks that no other phone has changed or already ended it, so results can't be overwritten. If the save fails, the screen says so and gives you a Save Again button.", adminOnly: true },
      { type: "fix", category: "Live table", text: "Locking your screen or refreshing mid-game can no longer replace changes made on another phone.", adminOnly: true },
      { type: "fix", category: "Live table", text: "Going back to the table and ending the game again no longer lists rebuys twice, and chip requests that were already cancelled can't be applied.", adminOnly: true },
      { type: "fix", category: "Live table", text: "The TV screen shows the real next blinds and breaks when a blind schedule is set." },
      { type: "fix", category: "Polls", text: "Reminder links that cover several nights now let you answer each night separately." },
      { type: "fix", category: "Polls", text: "Home only calls a night confirmed once it's locked in, and voting reminders carry on across New Year." },
      { type: "fix", category: "Polls", text: "The calendar says when it couldn't load instead of looking empty, and a brief outage no longer removes nights from your phone's calendar." },
      { type: "fix", category: "Polls", text: "A night you cancel stays cancelled: automatic confirming won't lock it back in.", adminOnly: true },
      { type: "fix", category: "Payments", text: "If a game is edited after someone was marked paid, balances now show just the difference, in whichever direction it falls." },
      { type: "fix", category: "Payments", text: "A game that fails to load asks you to try again instead of saying it doesn't exist." },
      { type: "fix", category: "Players", text: "Award cards now always agree with the leaderboards, and balances include any merged names." },
      { type: "fix", category: "Players", text: "Head-to-head counts dead-even nights as ties, and only says \"you\" on your own profile." },
      { type: "improvement", category: "Players", text: "The recap's biggest-loser card is now called Biggest Donor." },
      { type: "improvement", category: "Behind the scenes", text: "Updated the app's framework and patched packages with known security problems.", adminOnly: true },
      { type: "improvement", category: "Behind the scenes", text: "Crash alerts are limited to one per problem per day and ten a day in total. Scheduled jobs that fail are now reported as failed.", adminOnly: true },
      { type: "improvement", category: "Behind the scenes", text: "The backup now covers 13 more tables, and the weekly copy includes profile photos.", adminOnly: true },
    ],
  },
  {
    version: "2.12.185",
    date: "December 21, 2026",
    summary: "Tidied up the Polls page's code behind the scenes",
    items: [
      { type: "improvement", text: "Tidied up the Polls page's code into smaller files behind the scenes, no visible change.", adminOnly: true },
    ],
  },
  {
    version: "2.12.184",
    date: "December 21, 2026",
    summary: "Tidied up the new-game page's code behind the scenes",
    items: [
      { type: "improvement", adminOnly: true, text: "Tidied up the new-game page's code into smaller files behind the scenes, no visible change." },
    ],
  },
  {
    version: "2.12.183",
    date: "December 21, 2026",
    summary: "Internal tidy-up of the Me page's code",
    items: [
      { type: "improvement", text: "Tidied up the Me page's code into smaller files behind the scenes, no visible change.", adminOnly: true },
    ],
  },
  {
    version: "2.12.182",
    date: "December 21, 2026",
    summary: "Behind-the-scenes tidy-up of the profile page's code",
    items: [
      { type: "improvement", text: "Tidied up the profile page's code into smaller files behind the scenes, no visible change.", adminOnly: true },
    ],
  },
  {
    version: "2.12.181",
    date: "December 21, 2026",
    items: [
      { type: "feature", text: "When a page crashes for a player, an admin now gets a push alert about it (same as a failed scheduled job already does), instead of only finding out by accident.", adminOnly: true },
    ],
  },
  {
    version: "2.12.180",
    date: "December 21, 2026",
    summary: "Another \"Could lose to\" wording fix on well-connected boards",
    items: [
      { type: "fix", text: "The Hand Helper could still misname a \"could lose to\" threat on boards where one card always helps a little, even though it never lands in that exact spot — for example, naming a King as a universal threat to your High Card hand just because a King always makes at least a pair. It now only gives that general wording when the card genuinely belongs in that specific threat, and shows a real example instead when it doesn't." },
    ],
  },
  {
    version: "2.12.179",
    date: "December 21, 2026",
    summary: "Fixed a misleading \"Could lose to\" example on paired boards",
    items: [
      { type: "fix", text: "On a board that pairs twice (like two 8s and two 6s), the Hand Helper could suggest \"anyone holding an 8\" beats you, when really only an 8 paired with a specific other card does. It now only makes that general claim when it's actually true for any partner card, and shows a specific example otherwise." },
    ],
  },
  {
    version: "2.12.178",
    date: "December 21, 2026",
    summary: "Hand Helper's \"Could lose to\" now catches bigger hands of your own category",
    items: [
      { type: "fix", text: "The Hand Helper's \"Could lose to\" list was only warning you about a completely different, higher-ranked hand (like someone making quads while you hold a full house) — it missed a BIGGER version of your own hand, like a higher full house. It now checks the actual hand value, not just the category, so a bigger full house, flush, two pair and so on all show up too." },
    ],
  },
  {
    version: "2.12.177",
    date: "December 21, 2026",
    summary: "The Hand Helper joins the card-table look, finishing the live game screen",
    items: [
      { type: "improvement", text: "The Hand Helper is now your own private corner of the table: your hole cards and the board sit in sunk card spots on the felt, with the next empty spot seamed in green so you can see where the next card goes. It's still private to your device and nothing you enter is saved anywhere." },
      { type: "improvement", text: "Your best hand, the \"Where you stand\" bar and the \"Could lose to\" list are easier to read at a glance, with a coloured stripe down each threat in its hand's colour." },
      { type: "improvement", text: "The card picker now looks like the rest of the table. The suit buttons sink in and glow in their own colour while you hold or open them. Holding a suit and sliding up to pick a rank works exactly as before." },
    ],
  },
  {
    version: "2.12.176",
    date: "December 21, 2026",
    summary: "The fix-up and pop-up screens on the live game join the card-table look",
    items: [
      { type: "improvement", text: "When the chips don't add up at End Game, the \"Who's wrong?\" screen now reads like a proper chip count audit: buy-ins and cash-outs in two sunk boxes, a red \"short by\" or \"over by\" box that turns green once it balances, and a cyan stripe next to any cash-out you've changed. Splitting the gap evenly still shows everyone's before and after first, and nothing is saved until you confirm." },
      { type: "improvement", text: "Tapping an event in the Events list opens a fix-up sheet built like the rest of the table, with the event in its own box and a stripe showing whether it's been edited or undone. The Un-bust, Change amount and Remove buttons now press down when you tap them." },
      { type: "improvement", text: "The Add Player, Advance Level, End Game and keyboard shortcut pop-ups are now small pieces of felt inside a padded rail, with sunk boxes for the current blinds and the pot, and buttons that press down when you tap them." },
    ],
  },
  {
    version: "2.12.175",
    date: "December 21, 2026",
    summary: "The event log and the final results join the card-table look",
    items: [
      { type: "improvement", text: "The Events list on the live game screen now matches the Table Audit box above it: the same padded rail round green felt, with each event on its own slip with a coloured stripe down its side (green for buy-ins and rebuys, red for busts, cyan for level changes). Undone events are crossed out with a dashed \"undone\" tag, and edited ones get a yellow \"edited\" tag, so you can tell them apart at a glance." },
      { type: "improvement", text: "The results screen after you end a game is laid out on the felt too. The standings sit on the table with a gold stripe for the night's top winner, green for everyone up and red for everyone down, and rows still waiting to be revealed look like face-down cards. The drumroll reveal plays just like before." },
      { type: "improvement", text: "The buttons on the results screen now press down when you tap them, and the notes about uneven chip counts and one-night guests sit in their own sunk boxes with a coloured stripe." },
    ],
  },
  {
    version: "2.12.174",
    date: "December 21, 2026",
    summary: "More of the live game screen joins the card-table look",
    items: [
      { type: "improvement", text: "The Table Audit box on the live game screen is now built like the rest of the table: a dark padded rail round green felt. Buy-ins and cash-outs sit in two sunk boxes, the chips still on the table stand out in cyan, and a thin bar shows how many players are still in." },
      { type: "improvement", text: "On phones, the bar at the bottom of the live game screen has chunkier buttons that press down when you tap them, and the clock sits in its own sunk box with the blinds shown in cyan. The \"...\" menu at the top of the player list opens as a small piece of felt, with each tool's icon in its own round slot." },
      { type: "improvement", text: "The Undo message that pops up after a bust, rebuy or timer reset now looks like part of the table, with a green strip down its side, and a thin bar along its bottom that shrinks so you can see how long you've got to undo." },
      { type: "improvement", text: "Chip requests from players now show as a cyan button with a blinking dot instead of a flashing box. The review screen is built like the table too: their claim sits in its own box, your recount comes below it, and the Confirm button only lights up when your count matches theirs, just like before." },
    ],
  },
  {
    version: "2.12.173",
    date: "December 21, 2026",
    summary: "The live game screen now looks like a real card table",
    items: [
      { type: "improvement", text: "The timer and the player list on the live game screen are now built like a poker table: a dark padded rail round a green felt centre, with a stitched seam just inside the rail. The timer's rail turns yellow when time is running low and red when it's up, just like before." },
      { type: "improvement", text: "Each player is now a seat on the felt, with a coloured strip down the left edge: green while they're playing, red once they've busted, grey once they've cashed out. Players who are done for the night also say \"Bust\" or \"Out\" (\"Busted\" or \"Cashed out\" on a bigger screen) next to their name." },
      { type: "improvement", text: "The rebuy buttons now look like poker chips, and the money boxes sit sunk into the felt like a chip tray. The running total on a phone card is labelled \"Net\" so it's clear what it means." },
      { type: "improvement", text: "On phones and tablets, the blinds and time strip above the player list now has a thin bar along its bottom that shrinks as the level runs down. The bar at the bottom of the screen shows the money In and Out in two separate boxes so they're easier to read at a glance. Everything works exactly as before." },
    ],
  },
  {
    version: "2.12.172",
    date: "December 21, 2026",
    summary: "Pay Winners, Player Merge and Restore Games join the Admin Console look",
    items: [
      { type: "improvement", adminOnly: true, text: "Pay Winners, Player Merge and Restore Games now match the rest of the Admin Console: an admin badge above each title, a faint grid behind the header, and lists laid out as panels with a header bar. Each keeps its own colour so you can tell them apart at a glance: green for paying out money, purple for merging names, cyan for restoring games." },
      { type: "improvement", adminOnly: true, text: "Pay Winners: the progress box has a header showing what percentage is marked paid, and the note that the app never sends money itself now sits in its own box so it's easy to read. Each winner gets a strip down the left edge that turns green once they're fully paid, and the \"Mark paid\" buttons are green so they stand out. Amounts, PayPal links and \"settle the difference\" work exactly as before." },
      { type: "improvement", adminOnly: true, text: "Player Merge and Restore Games: the add-alias form, the alias list and the bin of deleted games are laid out as panels with a count in the header. Removing an alias still asks you to confirm first, and a deleted game whose details can't be found gets an amber strip." },
    ],
  },
  {
    version: "2.12.171",
    date: "December 21, 2026",
    summary: "Feedback, Site Activity and Attendance join the Admin Console look",
    items: [
      { type: "improvement", adminOnly: true, text: "Feedback, Site Activity and Attendance now match the rest of the Admin Console: the cyan admin badge above each title, a faint grid behind the header, and lists laid out as console panels with a header bar." },
      { type: "improvement", adminOnly: true, text: "Feedback: each message has a coloured strip down its left edge showing its status (green for new, cyan for seen, yellow for planned, orange for in progress, grey for done), and the filter buttons show a matching dot. The What's New note box now says plainly whether the note is Live or Hidden." },
      { type: "improvement", adminOnly: true, text: "Site Activity: the numbers at the top are bigger and easier to scan, and anyone not seen for 30+ days gets an amber strip and an \"overdue\" count in the list header. The raw visit log is still tucked away at the bottom, closed until you open it." },
      { type: "improvement", adminOnly: true, text: "Attendance: the busiest night is highlighted in the day-of-the-week chart and named in its header, the bars have faint guide lines, and the monthly chart is now cyan to match. The 4w / 6w / 8w / 12w buttons work the same as before." },
    ],
  },
  {
    version: "2.12.170",
    date: "December 21, 2026",
    summary: "The Admin page now looks like a control room",
    items: [
      { type: "improvement", adminOnly: true, text: "The Admin page is now an Admin Console: a cyan \"Restricted · Admin clearance\" badge up top, a faint grid behind the header, and every tool tile numbered 01, 02, 03 and so on. Tiles light up cyan with a glowing edge when you hover them. Every tool still goes to the same place." },
      { type: "improvement", adminOnly: true, text: "Auto-confirm Rules, Co-hosts, Leftover Live Games and Test Games share the same look: a small admin badge above each title, and lists laid out as console panels with a header bar." },
      { type: "improvement", adminOnly: true, text: "Auto-confirm Rules shows whether your numbers are saved, unsaved or invalid, and what's currently saved under each box. Co-hosts shows how many admins and players there are at the top, and asks you to confirm any change in a clearly marked yellow box. Make admin stays green and Remove admin stays red." },
      { type: "improvement", adminOnly: true, text: "Leftover Live Games shows how many abandoned tables it found, or \"All clear\" when there are none. Test Games shows how many games there are and how many have ended, and a player's results table uses monospaced numbers so they line up. Discard and Delete still ask before anything is removed." },
    ],
  },
  {
    version: "2.12.169",
    date: "December 20, 2026",
    summary: "Watching the game now feels like watching it on TV",
    items: [
      { type: "improvement", text: "TV mode and the Watch Live page now look like a sports broadcast: a red ON AIR badge in the corner, and a stadium-style scoreboard clock with faint unlit digits behind the time." },
      { type: "improvement", text: "The blinds sit in a two-sided scoreboard panel (Small | Big), and the players-in, pot, rebuys and busts figures form one scoreboard strip." },
      { type: "improvement", text: "A news-style ticker scrolls along the bottom of the TV with the level, blinds, players left, pot and the latest events. Watch Live gets the same ticker under its header, and the newest event in the log is highlighted." },
      { type: "improvement", text: "When the TV or Watch Live page has nothing live to show (loading, game over, a bad link), you now get an Off Air 'please stand by' card with TV colour bars." },
    ],
  },
  {
    version: "2.12.168",
    date: "December 20, 2026",
    summary: "Logging in now feels like walking through the club door",
    items: [
      { type: "improvement", text: "The login, sign-up and password pages now look like the clubhouse's members' entrance: a poker chip with a keyhole in the middle sits above a door with a peephole slot and a glowing handle." },
      { type: "improvement", text: "When you sign up, your player name appears on a member's key fob as you type it." },
      { type: "improvement", text: "The chip changes with what's happening: an envelope when a link is on its way to your inbox, a spinner while a reset link is checked, an open lock once your new password is saved, and a red warning if the link has expired." },
    ],
  },
  {
    version: "2.12.167",
    date: "December 20, 2026",
    summary: "Your invite now arrives as an admission ticket",
    items: [
      { type: "improvement", text: "Tapping the RSVP link from a notification or WhatsApp now opens an admission ticket for the night: Admit One across the top, the date in big letters, and the start time and how many seats are already taken." },
      { type: "improvement", text: "The I'm in / I'm out buttons sit on a tear-off stub below a perforated line, and answering stamps the stub with Admitted (or Seat released). You can still switch your answer from there." },
      { type: "improvement", text: "An expired link now shows a ticket stamped Void, with a button that takes you straight to the calendar." },
    ],
  },
  {
    version: "2.12.166",
    date: "December 20, 2026",
    summary: "Print a new player's rookie card",
    items: [
      { type: "improvement", text: "Adding a player now feels like printing their first card: a foil-edged rookie card (the same style as the profile page) shows their photo in a glowing foil ring, and their name appears on it as you type." },
      { type: "improvement", text: "A camera badge on the photo makes it clear you can tap to upload, even on a phone, and the framing area shows printer's crop marks and a Choose a photo button until you pick one." },
    ],
  },
  {
    version: "2.12.165",
    date: "December 20, 2026",
    summary: "Set up the night like a tournament director",
    items: [
      { type: "improvement", text: "Starting a new game now works like a tournament director's setup sheet: six numbered steps (players, venue, blinds, timer, buy-in, schedule), each with its own colour edge and a tick that lights up once it's sorted." },
      { type: "improvement", text: "A progress bar across the top shows how many steps are ready, and each player you pick gets a seat number in the order you tapped them." },
      { type: "improvement", text: "A ticket at the bottom sums up tonight's table (players, venue, blinds, timer, buy-in and schedule) right above the Start button, and the blind schedule preview now reads as a ladder from one level to the next." },
    ],
  },
  {
    version: "2.12.164",
    date: "December 20, 2026",
    summary: "Your year in poker, wrapped",
    items: [
      { type: "improvement", text: "The yearly recap now opens like a wrapped story: the year in giant letters, then the season's big numbers (pot moved, sessions, players, food) as bold callouts." },
      { type: "improvement", text: "Each award is a story slide with a progress strip along the top, the winning number front and centre and who it goes to underneath. The quarterly Season Wrap gets the same slides, plus a big title card for the quarter." },
      { type: "improvement", text: "The year champion gets a gold-edged card, each quarter's champion has its own tile, and the year-end standings mark the top three with gold, silver and bronze." },
    ],
  },
  {
    version: "2.12.163",
    date: "December 20, 2026",
    summary: "What's New reads like a release log",
    items: [
      { type: "improvement", text: "The What's New page now looks like a release log: a header showing the current version, and every release day hangs off a timeline running down the page, with the newest one glowing green." },
      { type: "improvement", text: "Each change has a marker beside it, like a code diff: + for new features, ~ for improvements, ✓ for fixes and ! for breaking changes, in the same colours as before. There's a key at the top." },
      { type: "improvement", text: "Coming up has dashed edges to show it isn't released yet, and each version number shows as a little tag." },
    ],
  },
  {
    version: "2.12.162",
    date: "December 20, 2026",
    summary: "The How It Works guide reads like a player's handbook",
    items: [
      { type: "improvement", text: "The How It Works guide now looks like a rulebook: a contents page up top (it stays beside you down the side on a bigger screen), and each section is a chapter with its own tab and a big stamped chapter number." },
      { type: "improvement", text: "The points in each chapter are numbered like rules (1.1, 1.2 and so on), and the little animated examples sit in figure frames." },
    ],
  },
  {
    version: "2.12.161",
    date: "December 20, 2026",
    summary: "The top of Home reads like a control console",
    items: [
      { type: "improvement", text: "The game banner, alerts card, balance chip, headline numbers and profit chart at the top of Home now share one look: a glowing coloured edge down the side and a small status label, so they read as one console." },
      { type: "improvement", text: "The next-game banner shows the date as a little glowing readout, and a live game gets a red LIVE light." },
    ],
  },
  {
    version: "2.12.160",
    date: "December 20, 2026",
    summary: "Game pages read like a post-game report",
    items: [
      { type: "improvement", text: "Each game now opens with a report header: a ticket stub with the date, and a strip showing how long it ran, who played and the pot." },
      { type: "improvement", text: "Standings look like a box score, with numbered ranks, gold, silver and bronze for the top three winners, and a glowing ring around the night's winner." },
      { type: "improvement", text: "Payments look like till receipts with torn edges, and anyone who has paid gets a PAID stamp across their line." },
    ],
  },
  {
    version: "2.12.159",
    date: "December 20, 2026",
    items: [
      { type: "fix", text: "Fixed profile pictures on the player card being cropped off-centre on phones." },
    ],
  },
  {
    version: "2.12.158",
    date: "December 20, 2026",
    summary: "Player profiles become collectible player cards",
    items: [
      { type: "improvement", text: "The top of every profile is now a foil-edged player card, with corner flourishes, a glowing ring round the photo and a medal on it showing where they rank all time." },
      { type: "improvement", text: "Verified and You badges sit along the top of the card, and the rank, win streak and attendance streak show as little pills under the lifetime total." },
      { type: "improvement", text: "Personal Bests are now engraved plaques, with the biggest win in gold." },
      { type: "improvement", text: "Recent Sessions are laid out as ticket stubs, with the date on the tear-off end and the money on the ticket." },
      { type: "improvement", text: "Head-to-Head and Rivals now look like fight cards, with a coloured edge showing who's ahead." },
    ],
  },
  {
    version: "2.12.157",
    date: "December 20, 2026",
    summary: "The Stats page gets a makeover",
    items: [
      { type: "improvement", text: "The Stats page (Pot Breakdown) now looks like the group's money vault, with a vault-dial badge up top and each section laid out as a numbered page of the ledger." },
      { type: "improvement", text: "The pot-size chart has a little key showing which colour is a normal night and which is the biggest pot ever." },
      { type: "improvement", text: "The Hall of Records is now a row of safe-deposit boxes, one per record. If a record doesn't exist yet, its box shows as locked." },
      { type: "improvement", text: "Volume by Player is now a proper ledger: numbered rows, ruled bars, a \"High roller\" tag for whoever's bought in the most, and a double-underlined total at the bottom." },
    ],
  },
  {
    version: "2.12.156",
    date: "December 20, 2026",
    summary: "The Leaderboards get a makeover",
    items: [
      { type: "improvement", text: "The Leaderboards now feel like a trophy cabinet: the title sits on a plaque with a gold trophy medal, and each board in the category list is a numbered name plate so you can see at a glance which one you're on." },
      { type: "improvement", text: "Every named board now opens with a podium — the top three stand on gold, silver and bronze steps, with a crown for first. Underneath, everyone races along their own lane towards a chequered finish, and the top three get gold, silver and bronze rings and rank coins." },
      { type: "improvement", text: "Season standings now show the season on a ticket stub (with Live or Final), a gold title plate for whoever's champion or leading, and medal coins down the ranks. A champion's badge is gold; a leader's stays green." },
      { type: "improvement", text: "The Rich List chart has a smarter card, the Awards link looks like a little ticket, and a board nobody qualifies for yet shows an empty podium instead of a plain line of text." },
    ],
  },
  {
    version: "2.12.155",
    date: "December 20, 2026",
    items: [
      { type: "improvement", text: "Swapped the pink on the Rivals page for cyan — rings, stripes, the chart and the \"corner\" labels all follow." },
    ],
  },
  {
    version: "2.12.154",
    date: "December 20, 2026",
    summary: "The Rivals page gets a makeover",
    items: [
      { type: "improvement", text: "The Rivals page now looks like a fight poster: each player has their own corner (green and pink), their pictures sit in glowing rings, and the \"games finished ahead\" score sits in a VS badge between them. Whoever's up on money gets a little crown." },
      { type: "improvement", text: "The bar showing who finishes ahead more often is now a tug-of-war with a halfway mark, and the stats underneath are grouped as the \"Tale of the tape\"." },
      { type: "improvement", text: "The Running Net chart has glowing lines, a marked break-even line and a neater pop-up when you tap a game. Shared games are now numbered rounds, with a stripe and highlight showing who won each one." },
      { type: "improvement", text: "The Most-played rivalries list is now a row of little fight tickets with the number of games together on the stub, and picking two players who've never played together shows an empty fight card instead of a plain message." },
    ],
  },
  {
    version: "2.12.153",
    date: "December 20, 2026",
    summary: "The Me page gets a makeover",
    items: [
      { type: "improvement", text: "Your profile link at the top of the Me page is now a glowing member card: your picture in a neon ring, a Verified badge, and a tear-off stub showing how many sessions you've played (or \"New\" if you haven't played yet). If your account isn't linked to a player yet, you get a clear \"Unclaimed\" card explaining what to ask Toby." },
      { type: "improvement", text: "The settings are tidier and easier to read: Profile and Change Password each sit on their own card, your locked name and email are marked with a small Locked tag so it's obvious they can't be edited here, and Monzo and PayPal handles each get their own little payment card." },
      { type: "improvement", text: "Saved and error messages now come with an icon, the save buttons glow, and the Session card is now a ticket with Logout on the tear-off stub." },
    ],
  },
  {
    version: "2.12.152",
    date: "December 20, 2026",
    summary: "The Polls page gets a makeover",
    items: [
      { type: "improvement", text: "Every month on the Polls page is now its own glowing card, with a little playing-card badge, how many game nights are on offer, how many you're in for and how many are locked in. Friday to Sunday are picked out in the day headings so the weekends stand out." },
      { type: "improvement", text: "Days are easier to read at a glance: nights you're in glow green, the number of people in sits in a small green pill, confirmed nights get a glowing ring and a padlock badge, today has a blue outline, and days you said no to are crossed through." },
      { type: "improvement", text: "The Upcoming Weekend Leader is now a ticket with a big date stub and the faces of everyone who's in, and the colour key shows a mini version of each kind of day." },
      { type: "improvement", text: "Tapping a day opens a redesigned sheet: a date stub at the top, bigger Yes / Maybe / No buttons, a bar showing how the votes split, and everyone who's answered shown as name tags. On phones the bottom of the sheet no longer hides behind the menu bar." },
    ],
  },
  {
    version: "2.12.151",
    date: "December 20, 2026",
    summary: "Fixed the flicker properly this time",
    items: [
      { type: "fix", text: "The flicker wasn't the award cards themselves — it was their constant auto-scroll forcing Chrome to redraw other glass cards on the page (like Season Race), even though those cards never move. Fixed at the source." },
    ],
  },
  {
    version: "2.12.150",
    date: "December 20, 2026",
    summary: "Fixed a flicker on the award cards",
    items: [
      { type: "fix", text: "Fixed a flicker along the top of the Home award cards (Money Printer, Probably Cheating, etc.) caused by the row's constant auto-scroll." },
    ],
  },
  {
    version: "2.12.149",
    date: "December 20, 2026",
    summary: "Past games get the ticket look",
    items: [
      { type: "improvement", text: "Every game in Past Sessions on the Games page is now a ticket like the ones in Home's Recent panel: a torn-off date stub with the year, the winner with their cash-out and profit, a bar showing their share of the pot, and a little stack of chips that gets taller the bigger the pot was." },
      { type: "improvement", text: "Games that still have money owed carry a glowing red Unsettled tag, and close or one-sided nights get a Photo finish or Runaway tag. The newest game is marked Latest." },
      { type: "improvement", text: "Each game's location now shows on phones too, not just on bigger screens." },
    ],
  },
  {
    version: "2.12.148",
    date: "December 20, 2026",
    summary: "The Players page gets proper player cards",
    items: [
      { type: "improvement", text: "Every player on the Players page now has a proper roster card. Each one glows green if they're up overall and red if they're down, and a blue ring around their photo fills up with how often they finish a night up, with the percentage shown underneath." },
      { type: "improvement", text: "The three biggest earners of all time get a gold, silver or bronze crown on their photo, whatever order you sort the list in." },
      { type: "improvement", text: "On phones, each row now also shows the date of the player's last game." },
    ],
  },
  {
    version: "2.12.147",
    date: "December 20, 2026",
    summary: "Your stats card and the Season race get a fresh look",
    items: [
      { type: "improvement", text: "Your own stats card on Home has been rebuilt: your lifetime total is front and centre with a little line showing how it's gone over time, plus how many nights you've played and how often you finish up. Your last result sits underneath, and your last five games are shown as tiny poker chips marked W or L, newest on the right." },
      { type: "improvement", text: "The card glows green when you're up overall and red when you're down." },
      { type: "improvement", text: "The Season race card now has a gold trim to match the award cards, a bar showing how far through the season we are, and the leader's row is highlighted." },
    ],
  },
  {
    version: "2.12.146",
    date: "December 20, 2026",
    summary: "Fixed: the Home award cards weren't clickable on desktop",
    items: [
      { type: "fix", text: "On a computer (not a phone), clicking one of the scrolling award cards on Home didn't do anything — only dragging the row worked. A single click now opens that award's leaderboard, same as it always has on mobile." },
    ],
  },
  {
    version: "2.12.145",
    date: "December 20, 2026",
    summary: "The award cards on Home look like proper awards now",
    items: [
      { type: "improvement", text: "The scrolling award cards on Home (Money Printer, Probably Cheating and the rest) have been redesigned to feel like real trophies: each one has its own coloured rosette seal and award number, a shiny gold-foil edge, and a big faint outline of its icon in the background, so every award looks different at a glance." },
      { type: "improvement", text: "The winner now sits on their own little podium with a medal ring and a \"1\" badge round their picture, their number is bigger, and the runner-up gets a silver \"2nd\" tag underneath." },
    ],
  },
  {
    version: "2.12.144",
    date: "December 20, 2026",
    summary: "A fresh look for Recent games on Home",
    items: [
      { type: "improvement", text: "Each recent game on Home now looks like a game ticket: a big date stub on the left, the winner in the middle, and the pot drawn as a little stack of chips that's taller for bigger nights, so you can tell the games apart at a glance." },
      { type: "improvement", text: "Every recent game now shows how much of the pot the winner walked away with, and flags the close finishes and the runaway wins. The newest game is highlighted in green." },
    ],
  },
  {
    version: "2.12.143",
    date: "December 20, 2026",
    summary: "Faster card picking in the Hand Helper",
    items: [
      { type: "improvement", category: "Hand Helper", text: "Picking a card is now one quick move: press and hold a suit, slide your finger up the column of ranks that pops out, and let go on the one you want. The card under your finger is shown big beside the column so you can see it. Slide back down to cancel." },
      { type: "improvement", category: "Hand Helper", text: "Prefer tapping? Tap a suit and its 13 cards open right in the picker, no second screen. Cards already in play stay greyed out either way." },
    ],
  },
  {
    version: "2.12.142",
    date: "December 19, 2026",
    summary: "A lighter-weight Home, less box soup up top",
    items: [
      { type: "improvement", text: "The Awards Night and Season Wrap banners on Home are now a single compact row instead of a full-size card, so there's less to scroll past before your stats." },
    ],
  },
  {
    version: "2.12.141",
    date: "December 19, 2026",
    summary: "One consistent pot icon, everywhere pot appears",
    items: [
      { type: "improvement", text: "\"Pot\" is now drawn the same way everywhere it appears — a bucket of coins, fuller for the biggest pot on record — instead of a mix of a crown, a generic coins icon and a stray activity icon across Home, Stats and Games." },
    ],
  },
  {
    version: "2.12.140",
    date: "December 19, 2026",
    summary: "How It Works' section buttons now match the rest of the app",
    items: [
      { type: "improvement", text: "The jump-to-section buttons on How It Works now have the same glassy look and hover glow as the rest of the app's buttons, instead of a plain flat style." },
    ],
  },
  {
    version: "2.12.139",
    date: "December 19, 2026",
    summary: "Sessions icon fix, and a battery-friendlier Home",
    items: [
      { type: "fix", text: "Home's Sessions tile icon actually looks like two overlapping cards now, instead of a blob — the cards properly overlap each other instead of just crossing." },
      { type: "improvement", text: "The player superlatives carousel on Home now pauses its animation while scrolled off-screen, instead of running constantly in the background." },
    ],
  },
  {
    version: "2.12.138",
    date: "December 19, 2026",
    summary: "Rough-edge pass: avatars, overflow, and a stray placeholder",
    items: [
      { type: "fix", text: "A profile's Rivals card now shows your best opponent and nemesis's actual photo, instead of falling back to initials even when they have a picture set." },
      { type: "fix", text: "The player superlatives carousel on Home no longer clips the first card's title for a moment right after the page loads." },
      { type: "fix", text: "Leaderboards' season and category filter rows now actually scroll on a phone instead of getting hard-clipped at the edge, with a fade to hint there's more." },
      { type: "fix", text: "The \"In The Black\" and \"Comeback Kid\" achievement descriptions no longer get cut off mid-sentence on a profile." },
      { type: "fix", text: "A changelog entry's version range and new/improved/fixed counts no longer wrap into a cramped jumble on a phone." },
      { type: "fix", text: "Login's password field no longer shows a placeholder that looks like a pre-filled password." },
    ],
  },
  {
    version: "2.12.137",
    date: "December 19, 2026",
    summary: "Hand Helper now shows what could beat you",
    items: [
      { type: "feature", text: "A new strength meter shows where your hand sits against the best this board can currently make, and a \"Could lose to\" list spells out exactly what beats you right now — the hand, the cards it needs, and how likely that is — all worked out from the board in front of you, nothing guessed." },
      { type: "improvement", text: "\"Your best hand\" now shows the actual five cards making it up, with your own hole cards marked, instead of just a line of text." },
      { type: "fix", text: "Closing the Hand Helper (even by tapping outside it) no longer wipes the cards you'd entered — reopen it mid-hand and everything you'd already picked is still there. Once the river's down, a \"Start next hand\" button clears it for you." },
    ],
  },
  {
    version: "2.12.136",
    date: "December 19, 2026",
    summary: "Better quality game-night sounds",
    items: [
      { category: "Sound", type: "improvement", text: "Buy-in, rebuy, bust, seat draw, cash-out, joining and a few other sounds have been rebuilt from full-quality source recordings — the old versions had been quietly downsampled and were sounding cheap and bit-crushed. The seat-draw drumroll is now a real snare roll instead of a dice rattle, and cash-out plays an actual cascade of chip clinks." },
    ],
  },
  {
    version: "2.12.135",
    date: "December 19, 2026",
    summary: "New pot icon",
    items: [
      { type: "improvement", text: "Total Pot and Lifetime Pot now show a bucket of gold coins instead of a loose handful of coins." },
    ],
  },
  {
    version: "2.12.134",
    date: "December 19, 2026",
    summary: "Slowed down the Omaha guide",
    items: [
      { type: "fix", text: "The animated \"How to play Omaha\" guide was running too quickly to read along with — each step now holds noticeably longer, and every demo has a pause button so you can stop and read at your own pace. Also fixed a layout jump where the page shifted slightly as the caption changed between a one-line and two-line step." },
    ],
  },
  {
    version: "2.12.133",
    date: "December 19, 2026",
    summary: "Hand Helper's card entry, overhauled",
    items: [
      { type: "improvement", text: "The Hand Helper's card picker now asks for a suit first, then a rank — two quick taps instead of one busy grid with four near-identical rows. Ranks everywhere now list low to high (2, 3, 4 ... J, Q, K, A)." },
      { type: "improvement", text: "Cards throughout the Hand Helper have more depth — a glossy finish and a neon glow when you tap one — and \"Your best hand\" now reveals with a colour and badge that gets more dramatic the stronger the hand." },
    ],
  },
  {
    version: "2.12.132",
    date: "December 19, 2026",
    items: [
      { type: "fix", text: "Added a hand-designed monochrome app icon so Android's themed-icon mode (home screen, install/launch splash) shows a spade-in-circle instead of a flat grey triangle.", adminOnly: true },
    ],
  },
  {
    version: "2.12.131",
    date: "December 19, 2026",
    summary: "One less confusing menu on a live table",
    items: [
      { type: "fix", text: "On a phone, the live table used to show two near-identical \"...\" buttons close together — one opened Seats/Chips/Hand helper/Add/Rules, the other opened only Sound. Sound now has its own speaker button, so there's just one \"...\" menu, and it's clearly where all those tools live." },
    ],
  },
  {
    version: "2.12.130",
    date: "December 19, 2026",
    summary: "Games page stat tiles, new Sessions icon",
    items: [
      { type: "improvement", text: "The Sessions tile's icon is now two overlapping playing cards instead of a single spade." },
      { type: "improvement", text: "Games' summary stats (Total Sessions, Lifetime Pot, Avg Duration, Most Active Day) now match the colourful stat-tile look used on Home, Stats and Profile." },
    ],
  },
  {
    version: "2.12.129",
    date: "December 19, 2026",
    summary: "An Omaha rules guide",
    items: [
      { type: "feature", text: "How it works now has an animated \"How to play Omaha\" guide: 4 hole cards, the 2-from-your-hand + 3-from-the-board rule, the four betting rounds, and showdown hand rankings." },
      { type: "feature", text: "A live game now has a Rules button (in the header, or under More on a phone) that jumps straight to that guide — handy for settling an argument mid-game." },
    ],
  },
  {
    version: "2.12.128",
    date: "December 19, 2026",
    summary: "A private hand helper for live games",
    items: [
      { type: "feature", text: "Live games now have a Hand Helper. Enter your own hole cards and the board privately on your own device, and it works out your best hand and, on the flop and turn, what you're drawing to (\"Flush: 9 outs\"). Defaults to Omaha, switchable to Hold'em. Nothing you enter is sent anywhere or saved — it's just for you." },
    ],
  },
  {
    version: "2.12.127",
    date: "December 19, 2026",
    summary: "Fixed Profile's Avg Buy-In icon",
    items: [
      { type: "fix", text: "Profile's Avg Buy-In tile showed a dollar-sign icon by mistake — it's now a pound sign, matching the rest of the app." },
    ],
  },
  {
    version: "2.12.126",
    date: "December 19, 2026",
    summary: "Colourful stat tiles",
    items: [
      { type: "improvement", text: "The number tiles on Home, Stats and Profile have a new look: each stat has its own colour (pot is cyan, sessions green, players yellow, biggest pot orange, food pink), a bigger number, a short note underneath and a large faded icon in the corner. The same stat is the same colour on every page." },
    ],
  },
  {
    version: "2.12.125",
    date: "December 16, 2026",
    summary: "A new app icon",
    items: [
      { type: "improvement", text: "The app icon now matches the chip in the top left of the app. If your home screen still shows the old one on iPhone, remove the app and add it again." },
    ],
  },
  {
    version: "2.12.124",
    date: "December 16, 2026",
    summary: "New looks for results, leaderboards and profiles",
    items: [
      { type: "improvement", text: "A night's results are now one winners and losers board. Tap a player to see what they put in, took out and spent on food." },
      { type: "improvement", text: "Leaderboards are now a race: each player's photo sits where their number falls, so you can see the gaps." },
      { type: "improvement", text: "Profiles open with a player card, followed by a bar for every night. Tap a bar to open that game." },
      { type: "fix", text: "Rivals shows player photos instead of initials, and season standings no longer cut off the best night." },
    ],
  },
  {
    version: "2.12.123",
    date: "December 16, 2026",
    summary: "Easier to scan on a phone",
    items: [
      { type: "improvement", text: "A past game now opens straight on the results. The achievements unlocked that night sit just below them." },
      { type: "improvement", text: "Player profiles show earned achievements and the next three to aim for. Tap Show all to see the rest." },
      { type: "improvement", text: "On a phone, the Games and Players lists use slimmer rows, so you can see several times as many without scrolling." },
      { type: "fix", text: "The Recent Sessions heading on a player profile is no longer cut off." },
    ],
  },
  {
    version: "2.12.122",
    date: "December 16, 2026",
    summary: "Three small phone fixes",
    items: [
      { type: "fix", text: "On a player profile, the last date under the Lifetime Performance chart is no longer cut off." },
      { type: "fix", text: "On the Players page, the sort buttons no longer break onto two lines on a phone." },
      { type: "improvement", text: "On a phone, the Recent list on the home page now shows your last three games in full, without its own scroll box." },
    ],
  },
  {
    version: "2.12.121",
    date: "December 16, 2026",
    summary: "Chip stacks are easier to read",
    items: [
      { type: "improvement", text: "The chip stacks in the charts are now easier to make out, especially on a phone. Each chip is a little thicker, with a dark line between chips and white edge marks that spiral up the stack." },
    ],
  },
  {
    version: "2.12.120",
    date: "December 16, 2026",
    summary: "Leaderboards fit laptop screens",
    items: [
      { type: "improvement", text: "On a computer, The Rich List chart now sizes itself to your screen, so the player names along the bottom are no longer cut off. On the other boards, the full ranked list now shows under the top three instead of being squeezed into a small scrolling box." },
    ],
  },
  {
    version: "2.12.119",
    date: "December 16, 2026",
    summary: "How It Works now covers guests, reactions and Send Feedback",
    items: [
      { type: "improvement", text: "The How It Works guide now mentions guests (a one-night guest at the live table), emoji reactions on a finished game, and the Send Feedback button for reporting a bug or sending an idea." },
      { type: "improvement", text: "On a phone, the \"Latest\" tag on the newest day in What's New now sits with its Major and Minor labels instead of pushing that day's date out of line with the days below." },
    ],
  },
  {
    version: "2.12.118",
    date: "December 16, 2026",
    summary: "Steadier numbers, a tidier podium and matching chips",
    items: [
      { type: "fix", text: "Numbers on Home, Stats and Leaderboards no longer flash up, drop to zero and count again while a page is loading. They still count up when you move between pages." },
      { type: "fix", text: "On small phones, the top three on a past game now fit properly: \"2nd Place\", \"3rd Place\" and the winner's amount each stay on one line." },
      { type: "improvement", text: "The chips in the paid tick, the celebration bursts and the How It Works settle-up demo are now the same side-on chips as the charts." },
    ],
  },
  {
    version: "2.12.117",
    date: "December 16, 2026",
    summary: "Guests show up properly in the night they played",
    items: [
      {
        type: "fix",
        text: "If a one-night guest won the most, Recent on Home and the Games list now name them as the winner instead of the next-best regular.",
      },
      {
        type: "fix",
        text: "Guests are now counted in a night's player number and found when you search the Games list by name. The top-three podium marks them with a Guest tag.",
      },
    ],
  },
  {
    version: "2.12.116",
    date: "December 16, 2026",
    summary: "Past games read properly on phones",
    items: [
      { type: "fix", text: "On a past game's Standings tab, food amounts no longer overlap the profit figure on phones. Money in, money out and food now sit on their own line under each player." },
      { type: "fix", text: "The payment breakdown on a past game's Payments tab is no longer squashed on phones: the label sits above the figures, and words like \"Cash-out\" stay on one line." },
    ],
  },
  {
    version: "2.12.115",
    date: "December 16, 2026",
    summary: "A padlock moment when a poker night locks in",
    items: [
      { type: "feature", text: "When a date on the Polls calendar locks in while you have the app open, its padlock now snaps shut on the day itself with a quick \"Game on\"." },
    ],
  },
  {
    version: "2.12.114",
    date: "December 16, 2026",
    summary: "Stat numbers count up to their value instead of appearing",
    items: [
      { type: "improvement", text: "The big numbers count up to their value when a page opens: the headline tiles on Home, the top-three figures on each Leaderboards board, and the key figures on Stats (Total Pot, Avg Pot, Food Spend, the biggest and smallest pot, and the Hall of Records). Figures further down the page count up as you scroll to them. It plays once, and turns off if your phone is set to reduce motion." },
    ],
  },
  {
    version: "2.12.113",
    date: "December 16, 2026",
    summary: "A drumroll for tonight's results",
    items: [
      { type: "feature", text: "When a game ends, the final standings are now revealed one by one, from last place up to first, with a drumroll before the biggest winner lands in a shower of chips and confetti. It takes a few seconds, plays once per game, and a tap on the table skips it." },
    ],
  },
  {
    version: "2.12.112",
    date: "December 16, 2026",
    summary: "A little \"settled\" moment when you mark someone paid",
    items: [
      { type: "feature", adminOnly: true, text: "Tapping Mark Paid now gets a quick flourish: the row glows green, the tick draws itself in and a poker chip flips up off the button. It takes about half a second, works on a game's Payments tab and the Payouts screen, and only plays when you tick someone, not when you open a game that's already paid. It stays still if your phone is set to reduce motion." },
    ],
  },
  {
    version: "2.12.111",
    date: "December 16, 2026",
    summary: "The blind timer and How It Works chips match the charts",
    items: [
      { type: "improvement", text: "The little chip stack on the live table's blind timer, and the stacks in the How It Works animations, now use the same side-on chips as the charts." },
    ],
  },
  {
    version: "2.12.110",
    date: "December 16, 2026",
    summary: "Redesigned the chip-stack charts, especially losing stacks",
    items: [
      { type: "improvement", text: "The poker-chip bar charts on Home, Leaderboards and Stats are redrawn: real stacked-chip art viewed side-on, with a checkered edge and a bit of shine, instead of the old bird's-eye chips. Losing stacks (the red bars hanging below the line) used to look odd from that top-down angle — they now read properly as a stack of chips." },
    ],
  },
  {
    version: "2.12.109",
    date: "December 16, 2026",
    summary: "Fixed: How It Works visits weren't counted in Site Activity",
    items: [
      { type: "fix", adminOnly: true, text: "The How It Works page was missing from Site Activity's list of known pages, so every visit to it was silently rejected instead of counted. Fixed." },
    ],
  },
  {
    version: "2.12.108",
    date: "December 16, 2026",
    summary: "How It Works now shows each feature moving, not just in words",
    items: [
      { type: "feature", text: "The How It Works page has a short looping animation at the top of five of its sections: voting on a night, how a night gets locked in, the live table, settling up, and the leaderboards. The names and amounts in them are made up. They only play while you can see them, and they stay still if your phone is set to reduce motion." },
    ],
  },
  {
    version: "2.12.107",
    date: "December 15, 2026",
    summary: "Fixed: a past game's page could scroll sideways on phones",
    items: [
      { type: "fix", text: "On a past game's page, the row of buttons at the top (Back, Share, and the admin's Settled/Edit/Delete controls) no longer forces the whole page to scroll sideways on a phone — they wrap onto a new line instead." },
    ],
  },
  {
    version: "2.12.106",
    date: "December 15, 2026",
    summary: "A \"Coming up\" list on What's New, so you can see what's being worked on",
    items: [
      { type: "feature", text: "What's New now has a \"Coming up\" section at the top whenever the host has something planned or in progress, such as an idea someone sent in. It's a short line in the host's own words, split into In progress and Planned. It never shows what anyone actually wrote in their feedback or who sent it. When nothing's on the list, the section isn't there." },
      { type: "feature", adminOnly: true, text: "The Feedback inbox now has five steps: New, Seen, Planned, In progress and Done (with a filter for each). Mark something Planned or In progress and a box appears to write a short line for players, like \"Working on letting you reposition your profile picture\". Only that line shows on What's New, and only once you've written it; leave it empty and the item stays hidden. Needs a one-off database update before it switches on." },
    ],
  },
  {
    version: "2.12.105",
    date: "December 15, 2026",
    summary: "Cards dealt: a little flourish when a new game starts",
    items: [
      { type: "feature", text: "When the host starts a new game, the live table now deals a hand. A small deck appears in the middle of the screen and four cards fly out to each player's picture, one at a time round the table like a real Omaha deal, with a green glow as they land. It plays once when the game starts and never again if you reload or come back to a game in progress. It skips itself if your phone is set to reduce motion." },
    ],
  },
  {
    version: "2.12.104",
    date: "December 15, 2026",
    summary: "Send feedback: tell the host about a bug or an idea from inside the app",
    items: [
      { type: "feature", text: "There's now a \"Send Feedback\" button in the menu (under More on a phone, in your account menu on a computer). Tap it, write a message, and optionally tag it as a Bug, an Idea or Other. It goes straight to the host. Your name goes with it, so they can ask what you meant." },
      { type: "feature", adminOnly: true, text: "New Feedback inbox on the Admin page. Every message shows who sent it, what kind it is and when, newest first. Mark each one New, Seen or Done, and filter by status. You also get a notification on your phone when a new one arrives. Needs a one-off database update before it switches on." },
    ],
  },
  {
    version: "2.12.103",
    date: "December 15, 2026",
    summary: "Crop your profile picture so your face sits right in the circle",
    items: [
      { type: "feature", text: "Choosing a profile picture now opens a crop step first. Drag the photo around inside a circle (and pinch, scroll or use the slider to zoom) until your face is where you want it, then tap Save. Everyone in the group now sees the framing you picked, not the app's guess at the middle of the photo. Tap your picture and choose Reposition / Crop any time to redo it. The Add Player page has the same crop step." },
    ],
  },
  {
    version: "2.12.102",
    date: "December 15, 2026",
    summary: "Emoji reactions on finished games",
    items: [
      { type: "feature", text: "You can now react to a finished game with an emoji: \ud83d\udc4d \ud83d\udd25 \ud83d\ude02 \ud83d\udcb0 \ud83d\ude05. The row sits under the results when the night ends, and on the game's page in the history afterwards. Tap an emoji to add yours and tap it again to take it back. Each emoji shows how many people used it and glows green when you're one of them; hold or hover over it to see who. Only the people who played that night can react, everyone else can still see them." },
    ],
  },
  {
    version: "2.12.101",
    date: "December 15, 2026",
    summary: "Guests: a friend-of-a-friend can play one night without an account",
    items: [
      { type: "feature", adminOnly: true, text: "On the live table, \"Add\" now has a \"Guest \u00b7 one night\" choice. Type a name, set their buy-in, and they join the table like anyone else: rebuys, busts, cash-out and the game log all work the same, and they show a small \"Guest\" tag. A guest can't share a name with a registered player. Guests have no account, so you settle up with them in person." },
      { type: "feature", text: "Games can now include a one-night guest. They appear on that game's results and history page (tagged \"Guest\"), but never on Leaderboards, Stats, Players, profiles, recaps or anyone's balance, and they don't get notifications or payment lines." },
    ],
  },
  {
    version: "2.12.100",
    date: "December 15, 2026",
    summary: "What's New: each update now says whether it's major or minor",
    items: [
      { type: "feature", text: "On the What's New page, every day of updates now carries \"Major\" and \"Minor\" labels next to its date. A release is major if it added something new (or changed how the app works) and minor if it was only fixes and small improvements. On a busy day the labels show how many of each, e.g. \"12 Major\" and \"32 Minor\". It's worked out automatically, so it covers all the past updates too." },
    ],
  },
  {
    version: "2.12.99",
    date: "December 15, 2026",
    summary: "Leaderboards: no more + and \u2212 at the same time",
    items: [
      { type: "fix", text: "On Leaderboards, a player with a loss no longer shows both a + and a \u2212 next to their figure (like \"+\u2212\u00a312.00\"). Losses now show a single \u2212 and appear in red, the same as on the other pages." },
    ],
  },
  {
    version: "2.12.98",
    date: "December 15, 2026",
    summary: "Install page: no more telling you to turn on notifications that are already on",
    items: [
      { type: "fix", text: "The Install page no longer tells you to turn on notifications when they're already on. It now says \"Notifications are on\", and only shows the turn-on steps if they're actually off." },
    ],
  },
  {
    version: "2.12.97",
    date: "December 15, 2026",
    summary: "Footer: the repeated Poker Tracker line is gone",
    items: [
      { type: "fix", text: "The bar at the bottom of every page no longer repeats the \"Poker Tracker\" name and tagline, since the header already shows them. On a phone the bottom bar is now hidden altogether, as it held nothing else. On a computer it still has \"What's new\" and the keyboard shortcuts hint." },
    ],
  },
  {
    version: "2.12.96",
    date: "December 15, 2026",
    summary: "End of game: buttons line up on the left",
    items: [
      { type: "fix", text: "On the end-of-game results screen, the \"Back to Table\" and \"Return to Dashboard\" buttons now sit on the left, not the centre, so they line up with the rest of the page." },
    ],
  },
  {
    version: "2.12.95",
    date: "December 15, 2026",
    summary: "Stats: every session in the pot chart now has its date",
    items: [
      { type: "fix", text: "On the Stats page, the \"Pot Size Per Session\" chart on a phone was hiding some of the dates under its chip stacks, so a session could appear with no date to tell it apart. Every session now shows its date. When the chart is too narrow for a date on one line, it's stacked over two lines (day, then month) instead." },
    ],
  },
  {
    version: "2.12.94",
    date: "December 15, 2026",
    summary: "New Game: 60-minute blind timer preset",
    items: [
      { type: "fix", adminOnly: true, text: "On the New Game page, the Blind Timer's \"Increase every\" quick buttons were 10, 15, 20 and 30 minutes, with no 60-minute option, even though 60 is now the default. A 60m button has been added next to them. It works the same way as the others and sets the same timer." },
    ],
  },
  {
    version: "2.12.93",
    date: "December 15, 2026",
    summary: "Live table: it's now obvious when the timer & log opens",
    items: [
      { type: "fix", text: "On a phone or tablet, tapping \"Show timer & log\" on the live table now makes it obvious it worked: the page scrolls down to the panel, which fades in, while the bar at the top stays highlighted and its arrow flips to show it's open." },
    ],
  },
  {
    version: "2.12.92",
    date: "December 15, 2026",
    summary: "Home: the Players tile now matches too",
    items: [
      { type: "fix", text: "On Home, the Players tile was still gold after the Pot tile was brought in line with Sessions and Biggest Pot. It's now the same neon green as the other three." },
    ],
  },
  {
    version: "2.12.91",
    date: "December 15, 2026",
    summary: "Home: the Pot tile now matches the other stat tiles",
    items: [
      { type: "fix", text: "On Home, the Pot tile was the only stat tile in cyan, so it didn't match Sessions and Biggest Pot next to it. It now uses the same neon green border, glow and icon colour as those tiles. Its numbers and where it links to haven't changed." },
    ],
  },
  {
    version: "2.12.90",
    date: "December 15, 2026",
    summary: "Home tab label fits on phones",
    items: [
      { type: "fix", text: "The home tab at the bottom of the screen now says \"Home\" again. The word \"Dashboard\" was too long for its slot on phones: it ran off the edge of the screen and into the Games tab." },
    ],
  },
  {
    version: "2.12.89",
    date: "December 15, 2026",
    summary: "End game: removed the redundant \"Fix\" button",
    items: [
      { type: "improvement", adminOnly: true, text: "On the \"Who's wrong?\" screen at the end of a game, each player had a \"Fix\" button next to their cash-out box that only jumped the cursor into that same box. You can already tap the box and type the right amount, so the button has been removed to keep the screen simpler. Nothing else about editing cash-outs has changed." },
    ],
  },
  {
    version: "2.12.88",
    date: "December 15, 2026",
    summary: "New Game: Custom blind schedule starts with the standard levels",
    items: [
      { type: "fix", adminOnly: true, text: "On the New Game page, choosing Blind Schedule \u2192 Custom now starts pre-filled with the standard levels: 10p/20p, 20p/40p, 30p/60p, 40p/80p and 50p/\u00a31, instead of a list worked out from whatever blinds were typed above. Each level uses the Blind Timer minutes from the form. You can still edit, add or remove levels, and if you switch Custom off and back on your edits are kept." },
    ],
  },
  {
    version: "2.12.87",
    date: "December 15, 2026",
    summary: "End game: preview the \"Split evenly\" before it's applied",
    items: [
      { type: "improvement", adminOnly: true, text: "When the chip count doesn't match the pot at the end of a game, tapping \"Split evenly instead\" used to change everyone's cash-out straight away. It now shows each player's result before and after (for example +\u00a35.00 \u2192 +\u00a33.50) and only applies the split when you tap \"Confirm split\". \"Cancel\" takes you back to fixing the counts. The way the gap is split hasn't changed." },
    ],
  },
  {
    version: "2.12.86",
    date: "December 15, 2026",
    summary: "What's New: the month header now stays at the top",
    items: [
      { type: "fix", text: "On What's New, the month header (e.g. \"December 2026\") could get stuck partway down your screen instead of staying pinned at the top while you scroll. It happened when you opened the page from the phone menu. It now always sits just under the top bar, however you got there." },
    ],
  },
  {
    version: "2.12.85",
    date: "December 15, 2026",
    summary: "Attendance page: Back to Admin now leaves the page",
    items: [
      { type: "fix", adminOnly: true, text: "On the Attendance page, changing the weeks filter (say 12w to 8w) and then tapping \"Back to Admin\" used to just undo the last filter change instead of leaving. \"Back to Admin\" now always takes you straight to Admin, and the weeks buttons no longer pile up in your browser history." },
    ],
  },
  {
    version: "2.12.84",
    date: "December 15, 2026",
    summary: "The buy-in you pick comes through on the live table",
    items: [
      { type: "fix", text: "The buy-in you choose when starting a game (e.g. £25) now always shows up where it should on the live table. Adding a late player used to open with a blank buy-in box whenever the game had been reopened from the home screen or on another phone; it now starts on the night's buy-in every time." },
    ],
  },
  {
    version: "2.12.83",
    date: "December 15, 2026",
    summary: "Undo on a game vote works again",
    items: [
      { type: "fix", category: "Polls", text: "Tapping Undo after voting on a game night used to fail with \"Failed to save vote\" and leave you with no vote at all. Undo now puts back exactly what you had before: your old answer if you switched, or no vote if it was your first tap." },
    ],
  },
  {
    version: "2.12.82",
    date: "December 15, 2026",
    summary: "Cash Out no longer busts the player",
    items: [
      { type: "fix", adminOnly: true, text: "Fixed the live table treating a player as busted the moment you typed anything into their Cash Out box. As soon as you typed the first digit, the player was greyed out with a red Undo button, and on phones their whole card collapsed away before you could finish typing, so a cash-out of £50 could be left sitting at £5. The player now stays as they are while you type, and settles when you tap away. The Undo button is only red for a real £0 bust, and a normal cash-out shows a plain grey Undo. Undoing a normal cash-out is now logged as \"cash-out undone\" instead of \"bust undone\"." },
    ],
  },
  {
    version: "2.12.81",
    date: "December 15, 2026",
    summary: "A celebration when you unlock an achievement",
    items: [
      { type: "feature", text: "When a game ends and someone unlocks an achievement, poker chips and confetti now burst up from the middle of the screen and tumble back down for a few seconds. It plays once per unlock on your phone, so opening the results again won't replay it, and it never blocks the \"Unlocked Tonight\" cards underneath. If your phone is set to reduce motion, it's skipped." },
    ],
  },
  {
    version: "2.12.80",
    date: "December 15, 2026",
    summary: "A chip stack for the blind timer",
    items: [
      { type: "improvement", text: "The blind-level timer on the live table now has a stack of poker chips beside the clock. The chips disappear from the top as the level runs down, so you can see at a glance how much time is left. The exact time is still shown in numbers. The stack turns yellow in the last minute, red when the level is over, and amber during a break." },
    ],
  },
  {
    version: "2.12.79",
    date: "December 15, 2026",
    summary: "Buzz on the live table",
    items: [
      { type: "improvement", adminOnly: true, text: "On the live table, your phone now gives a short buzz when you rebuy a player, bust a player out, or confirm a chip count, so you can feel it went through without looking. Phones without vibration support just skip it." },
    ],
  },
  {
    version: "2.12.78",
    date: "December 15, 2026",
    summary: "Chip stacks on the Stats page",
    items: [
      { type: "improvement", text: "The \"Pot size per session\" chart on the Stats page now shows each session as a stack of poker chips, like the profit chart on Home and Leaderboards, instead of a flat bar. The biggest pot is still picked out in green, and tapping a stack still opens that session." },
    ],
  },
  {
    version: "2.12.76",
    date: "December 15, 2026",
    summary: "Streaks on your profile",
    items: [
      { type: "feature", text: "Your profile page now shows a streak under your name when you have one. If you've won your last two or more games in a row, it says so (\"3-game win streak\"). If you've sat in on the last few game nights in a row, it says how many weeks you've gone without missing one. A streak only appears when it's worth mentioning, so you won't see anything if you don't have one." },
    ],
  },
  {
    version: "2.12.75",
    date: "December 15, 2026",
    summary: "Medals on the Season Race",
    items: [
      { type: "improvement", text: "The Season Race card on Home now shows the same medals as the Leaderboards page: a crown for the leader and a medal for 2nd and 3rd, instead of plain #1, #2 and #3 numbers." },
    ],
  },
  {
    version: "2.12.74",
    date: "December 15, 2026",
    summary: "Snooze the \"You owe\" reminder",
    items: [
      { type: "improvement", text: "The \"You owe\" note on the Home page now has a little bell button. Tap it to hide the note until tomorrow instead of seeing it every time you open the app. It comes back the next day if you still owe, and your Account page always shows the full balance." },
    ],
  },
  {
    version: "2.12.73",
    date: "December 15, 2026",
    summary: "A \"How it works\" guide",
    items: [
      { type: "feature", text: "New \"How it works\" page: a plain-English walk through voting on game nights, how a game gets locked in by itself, the live table, settling up, and what the leaderboards and stats mean. It's for new friends finding their feet, and for anyone who wants a reminder. You'll find it in the menu (under your name on a computer, under More on a phone) and on your Account page." },
    ],
  },
  {
    version: "2.12.72",
    date: "December 15, 2026",
    summary: "A pat on the back for a personal best",
    items: [
      { type: "feature", text: "If you win more in one night than you ever have before, you now get a push notification as soon as the game is saved: \"New personal best! You won £X tonight, your biggest night ever.\" It only fires for a real record (not a tie, and not your first game), and it follows your \"Results\" notification switch on the Account page." },
    ],
  },
  {
    version: "2.12.71",
    date: "December 15, 2026",
    summary: "Pick a co-host",
    items: [
      { type: "feature", adminOnly: true, text: "New \"Co-hosts\" tool on the Admin page. It lists everyone with an account and whether they're an admin or a player. Tap \"Make admin\" on a trusted friend so they can run the game when you can't, or \"Remove admin\" to take it back. You're asked to confirm each change first, and every change is logged." },
      { type: "improvement", adminOnly: true, text: "You can't change your own admin access from that page, so you can't lock yourself out by accident, and the last admin can never be removed." },
    ],
  },
  {
    version: "2.12.70",
    date: "December 15, 2026",
    summary: "Player taglines",
    items: [
      { type: "feature", text: "Add a one-line tagline under your name: a bit of banter, up to 40 characters. Open your own profile and tap \"Add a tagline\" (or \"Edit tagline\" if you already have one). Clear the box to remove it." },
      { type: "feature", text: "Taglines show under each player's name on the Leaderboards, including the season standings." },
      { type: "feature", adminOnly: true, text: "Host control: on any player's profile, the host can add, change or remove their tagline." },
    ],
  },
  {
    version: "2.12.69",
    date: "December 15, 2026",
    summary: "Attendance analytics for the host",
    items: [
      { type: "feature", adminOnly: true, text: "New Attendance page in Admin. It lists who hasn't played in 4, 6, 8 or 12 weeks (longest gap first), shows which night of the week gets the most games and the best turnout, and charts the average number of players per game month by month. It's worked out from your existing games, with merged names counted as one person." },
    ],
  },
  {
    version: "2.12.68",
    date: "December 15, 2026",
    summary: "A felt table for live nights",
    items: [
      { type: "improvement", text: "The live table screen now has a faint green felt backdrop with a soft darkened edge, so it feels a bit more like a real card table. Everything else on the screen, including the money figures and buttons, is unchanged and just as easy to read." },
    ],
  },
  {
    version: "2.12.67",
    date: "December 15, 2026",
    summary: "A tidier What's New page",
    items: [
      { type: "improvement", text: "The What's New page is much easier to scan. Releases are now grouped under a month heading (like \"December 2026\") that stays pinned at the top as you scroll, and only the latest month is open. Tap an older month to unfold it." },
      { type: "improvement", text: "When several updates came out on the same day, they now sit together under that one date instead of as a pile of separate rows, with each day's changes still grouped into New, Improved and Fixed." },
    ],
  },
  {
    version: "2.12.66",
    date: "December 15, 2026",
    summary: "Side bets for the night",
    items: [
      { type: "feature", text: "New \"Side bets\" card on the live watch page. If you're playing that night, add a bit of fun, like \"first to bust buys pizza\", with a tap-to-use idea or two if you're stuck. Only players in the game can add one, and it's just for bragging rights: there's no money in it." },
      { type: "feature", text: "Once the game is saved, its page shows the night's side bets. The host picks who won each one (or \"No winner\"), and the winner shows up with a trophy." },
      { type: "feature", adminOnly: true, text: "Host controls for side bets: remove a bet from the live watch page, and set or change the winner on the finished-game page." },
    ],
  },
  {
    version: "2.12.65",
    date: "December 15, 2026",
    summary: "See how the night unfolded",
    items: [
      { type: "feature", text: "New \"Stack timeline\" chart on a finished game's page. Each player gets a line showing the money they had on the table through the night: it steps up when they buy in or rebuy, drops to £0 when they bust, and the far right shows what they cashed out with. Tap a name underneath to light up just their line. It only appears for games played since the rebuy log started (14 December) where someone rebought or busted." },
    ],
  },
  {
    version: "2.12.64",
    date: "December 15, 2026",
    summary: "Tune auto-confirm from Admin",
    items: [
      { type: "feature", adminOnly: true, text: "New \"Auto-confirm Rules\" page in Admin. You can now change how many yes votes lock a game night in (it was fixed at 4) and how many days ahead the morning check looks (fixed at 7), without needing a code change. Until you save something, it keeps using those same defaults." },
    ],
  },
  {
    version: "2.12.63",
    date: "December 15, 2026",
    summary: "Download your own poker data",
    items: [
      { type: "feature", text: "The Account page has a new \"Download my data\" button. It saves a spreadsheet (CSV) of every game you've played: your buy-in, cash-out and food, what that game left you owing or owed, and whether it's been paid. It only ever includes your own games and payments." },
    ],
  },
  {
    version: "2.12.62",
    date: "December 15, 2026",
    summary: "The bank-holiday star is explained on the poll calendar",
    items: [
      { type: "improvement", text: "The poll calendar's key now includes a gold star for \"Bank holiday weekend\", so you can tell what the star means without opening a date first." },
    ],
  },
  {
    version: "2.12.61",
    date: "December 15, 2026",
    summary: "Leaderboard tabs now show when there's more to scroll",
    items: [
      { type: "improvement", text: "The season and category tabs on Leaderboards now fade out at the right-hand edge when there are more options to scroll to, so it's clear the row keeps going on a phone. The fade goes away once you reach the end." },
    ],
  },
  {
    version: "2.12.60",
    date: "December 15, 2026",
    summary: "Home's stat tiles now match the cards above them",
    items: [
      { type: "improvement", text: "The four stat tiles on Home (Sessions, Pot, Players and Biggest Pot) now have a subtle coloured border and glow, matching their icons, the same way the Calendar and Season Race cards do. Sessions and Biggest Pot are green, Pot is cyan and Players is gold." },
    ],
  },
  {
    version: "2.12.59",
    date: "December 15, 2026",
    summary: "Clearer trend lines for players with only a few nights",
    items: [
      { type: "fix", text: "Player cards and the Home page no longer draw a misleading solid shape for players with only one or two nights logged. One night now shows a single dot, and two nights show a plain line. Players with three or more nights look the same as before." },
    ],
  },
  {
    version: "2.12.58",
    date: "December 15, 2026",
    summary: "Calendar banner reads properly when signed in",
    items: [
      { type: "fix", text: "When you're signed in, the \"Vote on the next date\" banner on Home no longer cuts its heading off mid-word (\"Vote on the next d...\") once the button says \"Vote now\". The heading now wraps onto a second line when it needs the room." },
    ],
  },
  {
    version: "2.12.57",
    date: "December 15, 2026",
    summary: "Stats now agree everywhere",
    items: [
      { type: "fix", text: "A break-even night (you finish exactly £0) is no longer counted as a win. Before, the leaderboards, win rates and badges treated it as one while the season tables didn't, so the numbers disagreed. Now a win always means finishing above £0, everywhere: win rates, win streaks, the home dashboard, your profile and the badges. A break-even night also no longer counts as a loss, so it breaks a losing streak too, and it shows as a grey dash instead of a W or L." },
      { type: "fix", text: "The \"In The Black\" and \"Comeback Kid\" badges no longer disappear. Once your lifetime total has gone above £0 after 5+ sessions, the badge is yours for good, dated to the night that did it, even if a rough night later dips you back down. It also stops the same badge being announced twice." },
      { type: "fix", adminOnly: true, text: "Player Merge now really merges. If you merge \"Tobby\" into \"Toby\", they count as one player on the leaderboards, season tables, awards, badges, profiles, rivals, recaps and share images, including their wins and streaks. Visiting the old name's profile opens the merged player's. Who owes what is still kept under the name written on the night, so no payments or balances change." },
    ],
  },
  {
    version: "2.12.56",
    date: "December 15, 2026",
    summary: "Pay winners now nets off what they owe you",
    items: [
      { type: "improvement", adminOnly: true, text: "On the Pay winners page, a winner who still owes you from another night now shows \"owes you £20 from Sat 5 Dec\" on their card, plus a \"Settle the difference\" button. Pay them just the difference, tap it, and both nights are marked settled together — no more paying £30 and then chasing £20. A debt too big to cancel against that payout is left open and flagged, since a night can't be settled in part." },
    ],
  },
  {
    version: "2.12.55",
    date: "December 15, 2026",
    summary: "Rebuy buttons fit on phones",
    items: [
      { type: "fix", text: "On the live table, the rebuy buttons (+£10.00, +£25.00, +£50.00) were cut off at the edge of the card on phones, so the last one looked like \"+£50.0\". They now fit on one line, and the running net drops to its own line underneath on the narrowest screens." },
    ],
  },
  {
    version: "2.12.54",
    date: "December 14, 2026",
    summary: "Quarterly Season Wrap",
    items: [
      { type: "feature", text: "Each quarter now gets its own \"Season Wrap\" once it finishes — a condensed trophy cabinet (Quarter Champion, Biggest Winner, Luckiest Night, Rebuy Royalty) with its own Share button, a Home banner until you open it, and a push letting you know it's ready." },
    ],
  },
  {
    version: "2.12.53",
    date: "December 14, 2026",
    summary: "Stale payment ticks now say so",
    items: [
      { type: "improvement", text: "If a game's buy-ins or cash-outs get edited after someone's already been ticked paid, the Payments tab now shows \"Paid £X, now owes £Y more\" instead of leaving a plain \"Paid\" tick that no longer matches reality." },
    ],
  },
  {
    version: "2.12.52",
    date: "December 14, 2026",
    summary: "Easier to read everywhere else, too",
    items: [
      { type: "improvement", text: "Finished the readable-text pass from a couple of releases back: the rest of the site's small, faint grey text — Leaderboards, Stats, Rivals, Account, Players, the changelog, the poll calendar, install guide, sign-up/login and the admin pages — is now the same 12px floor and readable grey as the money screens and live table already got." },
    ],
  },
  {
    version: "2.12.51",
    date: "December 14, 2026",
    summary: "Rivalry share picture, and \"story of the night\" lines",
    items: [
      { type: "feature", text: "Head-to-head on Rivals now has a \"Share\" button next to a real rivalry — makes a shareable \"You vs them\" picture with both players' photos, head-to-head record and who's ahead on money, ready for WhatsApp." },
      { type: "feature", text: "Finished games can now show a \"Story of the night\" — first out, most rebuys, and biggest comeback — on the results page and on the results poster. This needs the night's rebuy/bust log, so it won't show anything until that catches up on older nights; new ones will light up automatically." },
    ],
  },
  {
    version: "2.12.50",
    date: "December 14, 2026",
    summary: "Travelling-friendly dates, a lighter calendar feed",
    items: [
      { type: "fix", text: "Home's \"next game\" card and the \"you haven't voted yet\" prompt after signing in now work out \"today\" using UK time instead of your device's clock, so they no longer show the wrong day if you're signed in from a different timezone." },
      { type: "improvement", text: "Your subscribed calendar feed (\"Add to my calendar\") no longer keeps every game you've ever played — just the last year — so it stays a reasonable size instead of growing forever." },
      { type: "improvement", text: "The TV screen and the watch-along countdown now correct for the device's own clock being wrong, so a TV or streaming stick with a bad system clock still shows the right time left on the blind timer." },
    ],
  },
  {
    version: "2.12.49",
    date: "December 14, 2026",
    summary: "Delete your own account",
    items: [
      { type: "feature", text: "Account now has a \"Delete my account\" option, down in its own Danger Zone section. It permanently removes your login and saved payment details — your game history stays exactly where it is, listed under your name, because it was never tied to your account in the first place." },
    ],
  },
  {
    version: "2.12.48",
    date: "December 14, 2026",
    summary: "Count your own chips and request a trade through the host",
    items: [
      { type: "feature", text: "On the watch screen, you can now count your own chips on your phone and send it to the host as your claimed cash-out at the end of the night — the host independently re-counts the same chips and confirms it, instead of typing in every player's stack by hand." },
      { type: "feature", text: "Want to trade small chips in for bigger ones mid-game? Count what you're giving and what you want back (they have to balance in £ before you can send), and ask the host to make the swap — consolidation now goes through the host only, not player-to-player, so a chip that quietly goes missing between two players never happens again." },
      { type: "improvement", text: "If a request doesn't match what the host counts, it's simply declined — recount and resend, no public callout." },
    ],
  },
  {
    version: "2.12.47",
    date: "December 14, 2026",
    summary: "Accessibility polish: reduce motion, chart descriptions, keyboard picker",
    items: [
      { type: "improvement", text: "The site now respects your device's \"reduce motion\" setting for the scrolling highlights banner on the dashboard and the glowing \"Poker Tracker\" logo — both stay still instead of animating if you've turned that setting on." },
      { type: "improvement", text: "The profit charts (lifetime profit, pot size per session, head-to-head rivalries) now include a plain-text summary for screen readers, since the bars and lines themselves don't speak." },
      { type: "improvement", text: "The player picker on the \"Create Game\" page can now be used fully with just a keyboard — tab between players, press Space or Enter to add or remove them, and see a clear focus ring and selected state." },
    ],
  },
  {
    version: "2.12.46",
    date: "December 14, 2026",
    summary: "Cleaned up the old weekend polls",
    items: [
      { type: "improvement", text: "The old \"pick a weekend, then vote\" poll pages are gone — everyone's used the Yearly Calendar for a while now. The Admin \"Poll\" card no longer says \"No open poll\"; it shows the next date on the calendar and its yes count instead.", adminOnly: true },
    ],
  },
  {
    version: "2.12.45",
    date: "December 14, 2026",
    summary: "An \"After the game\" checklist",
    items: [
      { type: "feature", text: "The game page now opens with an \"After the game\" checklist for the host — results checked, poster shared, payments collected and winners paid, ticking itself off from the same data already on the page. It only shows up when something's still outstanding, and tapping an unticked item jumps straight to the right control (e.g. the WhatsApp chase message).", adminOnly: true },
    ],
  },
  {
    version: "2.12.44",
    date: "December 14, 2026",
    summary: "Removed the unused \"I've paid\" button",
    items: [
      { type: "improvement", text: "The \"I've paid\" button is gone from the game page and your Account page — it went unused since everyone pays Toby directly by bank transfer or cash anyway. You can still see what you owe and use the Pay links; Toby ticks it off once he's got it." },
      { type: "improvement", text: "The admin \"Payments to confirm\" list and \"Remind unpaid\" push button are gone along with it — there was nothing left to confirm or chase that way. The \"Copy WhatsApp reminder\" button still works for chasing people directly.", adminOnly: true },
    ],
  },
  {
    version: "2.12.43",
    date: "December 14, 2026",
    summary: "A Hall of Records on the Stats page",
    items: [
      { type: "feature", text: "Stats now has a \"Hall of Records\" card: biggest pot, longest game, and the biggest single-night win by any player — each one links straight to that session." },
    ],
  },
  {
    version: "2.12.42",
    date: "December 14, 2026",
    summary: "A shorter pre-game check",
    items: [
      { type: "feature", text: "Admin → Test Games now has a fold-out \"Pre-game check\" with just the 6 things worth confirming before a real game night, instead of digging out the full 17-step testing doc.", adminOnly: true },
    ],
  },
  {
    version: "2.12.41",
    date: "December 14, 2026",
    summary: "A bit of housekeeping",
    items: [
      { type: "improvement", text: "Renamed an internal file to match Next.js 16's new naming — no visible change.", adminOnly: true },
    ],
  },
  {
    version: "2.12.40",
    date: "December 13, 2026",
    summary: "Calendar voting, reworked",
    items: [
      { type: "feature", text: "Tapping a day on the voting calendar now opens Yes / Maybe / No instead of only ever marking you in — and voting now shows a quick confirmation with an Undo button if you tap the wrong one." },
      { type: "improvement", text: "Tap any day to see who's voted (In / Maybe / Can't make it, with avatars) — no more secret long-press to find out who's coming." },
      { type: "improvement", text: "Added a small colour key above the calendar (green = you're in, yellow = maybe, red = you said no, grey = no response yet) so the calendar explains itself." },
      { type: "improvement", text: "The calendar now shows the next 2-3 months by default instead of all 6 at once, with a \"show more months\" button if you want to look further ahead — fewer stray taps on the wrong month." },
    ],
  },
  {
    version: "2.12.39",
    date: "December 13, 2026",
    summary: "Site Activity now answers one question",
    items: [
      { type: "improvement", text: "Site Activity is now a short list of who hasn't opened the app lately — last seen per person, a clear flag past 30 days, and whether they have game alerts on — with the old raw visit/device log kept collapsed below for occasional debugging instead of taking over the page.", adminOnly: true },
      { type: "improvement", text: "Visit records older than 6 months are now deleted automatically every week, instead of being kept forever.", adminOnly: true },
      { type: "fix", text: "Submitting a made-up page address to the visit tracker (e.g. a fake path nobody actually visited) is now rejected instead of being stored and counted.", adminOnly: true },
    ],
  },
  {
    version: "2.12.38",
    date: "December 13, 2026",
    summary: "See who's in, and get the games in your own calendar",
    items: [
      { type: "feature", text: "The next game card on the Dashboard now shows the faces of everyone who's said yes, not just the headcount." },
      { type: "feature", text: "New \"Add to my calendar\" button on the Dashboard and your Me page — tap it to drop poker nights straight into your phone's calendar." },
      { type: "improvement", text: "Your Me page's next-game card also shows who's in, with the same little row of faces." },
    ],
  },
  {
    version: "2.12.37",
    date: "December 13, 2026",
    summary: "Small wording tidy-up",
    items: [
      { type: "improvement", text: "The home tab at the bottom of the screen now says \"Dashboard\" everywhere, instead of \"Home\" on phones and \"Dashboard\" everywhere else." },
      { type: "improvement", text: "Leaderboards now always shows the word \"Leaderboards\" on the page, above whichever category you're looking at." },
      { type: "improvement", text: "\"What's New\" is now called that everywhere — the page used to call itself \"Changelog\"." },
      { type: "improvement", text: "\"Total Volume\" is now \"Total Pot\", and rebuying in a live game now says \"rebought\" instead of \"rebuyed\"." },
    ],
  },
  {
    version: "2.12.36",
    date: "December 13, 2026",
    summary: "Honest messages when things don't load",
    items: [
      { type: "fix", text: "The voting calendar now shows \"Couldn't load, tap to retry\" on a bad connection instead of looking like there's nothing to vote on." },
      { type: "fix", text: "If the whole app hits a snag loading, you now get a friendly \"Hand Misdealt\" screen instead of a blank page." },
      { type: "fix", text: "Saving your Monzo/PayPal details now shows a plain-English message if it fails, instead of a technical one." },
    ],
  },
  {
    version: "2.12.35",
    date: "December 13, 2026",
    summary: "Posters draw without phoning Google",
    items: [
      { type: "improvement", text: "Share posters and link-preview cards now draw their text from fonts bundled with the app instead of fetching them from Google each time — one less thing that can slow down or fail when you share a result or a poll." },
    ],
  },
  {
    version: "2.12.34",
    date: "December 13, 2026",
    summary: "A more accurate alerts count",
    items: [
      { type: "fix", text: "\"Alerts on: X of Y players\" on the admin home now also counts the phone app, not just the website/home-screen install — so someone with alerts on only through the app no longer shows as \"off\".", adminOnly: true },
    ],
  },
  {
    version: "2.12.33",
    date: "December 13, 2026",
    summary: "A little more legible on the pay links",
    items: [
      { type: "fix", text: "The Revolut/Monzo/PayPal \"Pay\" buttons on your balance and on a game's settle-up page were a shade too small to read comfortably — bumped to match the rest of the readable text on those screens." },
    ],
  },
  {
    version: "2.12.32",
    date: "December 13, 2026",
    summary: "Tidier for screen readers and keyboards",
    items: [
      { type: "improvement", text: "Cleaned up some accessibility basics — form fields across sign-up, login, account, create-game and the game-history editor now have proper names, so tapping a label selects its box and a screen reader says something more useful than \"edit text\"." },
      { type: "improvement", text: "The three money boxes per player on the live table (buy-in, food, cash out) now announce which player they belong to, instead of just \"buy-in\" three times with no name." },
    ],
  },
  {
    version: "2.12.31",
    date: "December 13, 2026",
    summary: "Easier to read in a dim room",
    items: [
      { type: "improvement", text: "Brightened up and resized a bunch of small, faint grey text that was hard to make out in a dim room — buy-in labels, dates, \"awaiting confirmation\", and other bits on the money screens, the games list and the live table. First pass of a few; the rest of the site is still to come." },
    ],
  },
  {
    version: "2.12.30",
    date: "December 13, 2026",
    summary: "A smoother signup, with fewer dead ends",
    items: [
      { type: "feature", text: "Finishing signup now drops you on your account page, so you actually see the welcome tips (RSVP, install the app, leaderboards) instead of landing on the general dashboard." },
      { type: "improvement", text: "\"Name already taken\" now tells you what to do about it: if it's really you from an earlier game, ask Toby to sort it out — otherwise just pick a different name." },
      { type: "feature", text: "Typing a name that's a near-miss of an existing one (a stray letter, a typo) now gets a gentle \"did you mean…\" nudge next to the field, so a fat-fingered name doesn't quietly create a second, historyless you. It's just a suggestion — ignore it if the name really is new." },
      { type: "improvement", text: "Password fields on signup and login now have a show/hide eye icon, so you can check what you typed before submitting." },
      { type: "fix", text: "The player name field on signup no longer hints to your phone that it wants your email address." },
    ],
  },
  {
    version: "2.12.29",
    date: "December 13, 2026",
    summary: "The live-game conflict prompt now says what's actually different",
    items: [
      { type: "improvement", adminOnly: true, text: "When two phones on the same live table disagree, \"Load latest / Keep mine\" now lists which players' buy-ins or cash-outs actually differ, instead of just \"something changed\"." },
    ],
  },
  {
    version: "2.12.28",
    date: "December 13, 2026",
    summary: "Safer editing of an already-paid game",
    items: [
      { type: "fix", adminOnly: true, text: "Editing a game's buy-ins or cash-outs now warns you if anyone involved already has a payment tick or a pending claim, since the tick doesn't update on its own." },
      { type: "fix", adminOnly: true, text: "Confirming a payment claim now checks it still matches what's currently owed, and refuses if the game's been edited since — instead of quietly settling the wrong amount." },
    ],
  },
  {
    version: "2.12.27",
    date: "December 13, 2026",
    summary: "Alert on a signup claiming an existing player",
    items: [
      { type: "feature", adminOnly: true, text: "If someone signs up with a name that already has game history but no account, you now get a push about it — in case it's not actually the same person." },
    ],
  },
  {
    version: "2.12.26",
    date: "December 13, 2026",
    summary: "One-tap RSVP link for iPhone reminders",
    items: [
      { type: "feature", text: "iPhone ignores the \"I'm in\" / \"I'm out\" buttons on a reminder notification, so tapping one now opens a simple page with big In/Out buttons instead — no sign-in needed. It's a personal link, so it also works pasted straight into WhatsApp." },
    ],
  },
  {
    version: "2.12.25",
    date: "December 13, 2026",
    summary: "A WhatsApp reminder, reminder — now every Monday",
    items: [
      { type: "feature", text: "The \"pick your days\" nudge now goes out every Monday leading up to the next game weekend, not just once, so there's a whole week to decide." },
      { type: "feature", adminOnly: true, text: "Alongside it, you now get your own reminder on the same Mondays to post the voting nudge in the WhatsApp group too — since not everyone opens the app." },
    ],
  },
  {
    version: "2.12.24",
    date: "December 13, 2026",
    summary: "Groundwork against two phones overwriting a live save",
    items: [
      { type: "fix", adminOnly: true, text: "Laid the groundwork to stop two admin devices on the same live table from silently overwriting each other's save — takes effect once the database side is turned on." },
    ],
  },
  {
    version: "2.12.23",
    date: "December 13, 2026",
    summary: "Home's personal bits load together",
    items: [
      { type: "improvement", text: "Home loads your personal info a bit more smoothly: the next-game card, your balance chip and your stats strip used to each look up who's signed in separately, so they could pop in at slightly different moments. They now share one lookup, so they settle in together." },
    ],
  },
  {
    version: "2.12.22",
    date: "December 13, 2026",
    summary: "The admin Home \"Game\" card knows when tonight's on",
    items: [
      { type: "feature", text: "On a day with a confirmed game, the admin Home page's \"Game\" card now shows tonight's time, how many are in vs haven't answered, an avatar row of who's in, and a \"Start game with these players\" button that opens Create Game with them already picked — instead of just saying \"No game running\" until the table is actually opened.", adminOnly: true },
    ],
  },
  {
    version: "2.12.21",
    date: "December 13, 2026",
    summary: "Resume your live game from the offline screen",
    items: [
      { type: "feature", text: "The \"You're offline\" screen now offers a \"Resume live game\" button when it knows a game is still running — handy if the app got closed mid-game and reopens to no signal, since the game itself is always saved. The page also now checks for a real connection every few seconds, on top of the existing auto-reload, so a flaky signal is more likely to be caught." },
    ],
  },
  {
    version: "2.12.20",
    date: "December 13, 2026",
    summary: "Cancel an already-confirmed game night",
    items: [
      { type: "feature", text: "Admin can now cancel an already-confirmed game night: long-press the day on the calendar and pick \"Cancel this game night\", with an optional \"Game's off\" alert to everyone who'd been told it was on. This also takes the night off the calendar feed (poker.ics) and stops that day's \"Poker tonight\" reminder — previously the only way to undo a confirmed date was editing the database directly.", adminOnly: true },
    ],
  },
  {
    version: "2.12.19",
    date: "December 13, 2026",
    summary: "Undo near your thumb, clearer sync status",
    items: [
      { type: "improvement", text: "After a rebuy or bust, Undo now shows as a banner near the bottom of the screen (easier to reach with your thumb) for about 9 seconds, instead of a quick 5-7 second toast at the top." },
      { type: "feature", text: "Resetting the blinds clock now offers an Undo too, so an accidental Reset no longer loses the time that was left on the level." },
      { type: "improvement", text: "Tapping the \"Offline\" / \"On device\" / \"Saved\" status now explains what it means — previously that explanation only showed up as a hover tooltip, which doesn't exist on a phone." },
      { type: "improvement", text: "The settings and reset buttons on the live table's timer card are bigger and easier to tap." },
    ],
  },
  {
    version: "2.12.18",
    date: "December 13, 2026",
    summary: "\"Who's wrong?\" replaces silent Auto-Balance",
    items: [
      { type: "improvement", text: "When buy-ins and cash-outs don't match at End Game, you now get a \"Who's wrong?\" sheet listing every player's buy-in and cash-out side by side, with a \"Fix\" on each row — instead of a toast that quietly spread the gap across everyone's winnings. Splitting the difference evenly is still there, just moved to a de-emphasized \"last resort\" button at the bottom, and it shows the changes before you confirm them." },
    ],
  },
  {
    version: "2.12.17",
    date: "December 13, 2026",
    summary: "Rebuy and bust log kept with the game",
    items: [
      { type: "feature", text: "Every finished game now keeps its rebuy and bust log. Open a game's history page and tap \"Rebuy & bust log\" to see exactly when each buy-in, rebuy, bust and undo happened that night." },
    ],
  },
  {
    version: "2.12.16",
    date: "December 13, 2026",
    summary: "Clearer crash page, calendar fixed for travellers",
    items: [
      { type: "fix", text: "The \"Hand Misdealt\" crash page no longer prints the raw technical error message — just the plain \"Couldn't load this page\" explanation." },
      { type: "fix", text: "The voting calendar now works out \"today\" using UK time instead of your device's clock, so it no longer shows the wrong day (or, right around New Year, the wrong year) if you're voting from a different timezone." },
    ],
  },
  {
    version: "2.12.15",
    date: "December 13, 2026",
    summary: "Guard against a second live game",
    items: [
      { type: "feature", text: "The Games page now shows a \"Join live game\" banner whenever a table is already running, the same one already on Home — so it's obvious there's a game in progress instead of just a prominent \"Start New Game\" button." },
      { type: "improvement", text: "Tapping \"Start New Game\" while a game is already live now asks first (\"Resume that one\" or \"Start new anyway\") instead of silently letting you open a second table.", adminOnly: true },
      { type: "feature", text: "New admin page, \"Leftover Live Games\" (from Admin), lists every live table nobody ended — crashed tabs, abandoned games — with a Discard button to clear them out for good.", adminOnly: true },
    ],
  },
  {
    version: "2.12.14",
    date: "December 13, 2026",
    summary: "Cron job alerts",
    items: [
      { type: "feature", text: "If a scheduled job (auto-confirm, settlement reminders, weekly backup) fails, the admin now gets a push notification instead of finding out when something doesn't happen.", adminOnly: true },
      { type: "feature", text: "New \"Scheduled Jobs\" section on Admin shows when each job last ran and whether it succeeded.", adminOnly: true },
    ],
  },
  {
    version: "2.12.13",
    date: "December 13, 2026",
    summary: "Confirm before End Game",
    items: [
      { type: "improvement", text: "\"End Game\" now shows a confirm sheet — \"End the game? 6 players · pot £120.00\" — before saving the final results to history, so a stray tap can't finalize a game early. Cancel leaves everything exactly as it was." },
    ],
  },
  {
    version: "2.12.12",
    date: "December 13, 2026",
    summary: "Live table redesigned for phones",
    items: [
      { type: "feature", text: "On a phone, the live table now shows players first — the timer, table audit and event log fold away behind a compact \"blinds + time left\" strip you can tap open when you need them, instead of making you scroll past a full screen of them every time." },
      { type: "improvement", text: "A sticky bar at the bottom now always shows \"In £X · Out £Y\" next to the End Game button, so the totals stay on screen while you're typing in cash-outs." },
      { type: "improvement", text: "Players who've already cashed out collapse to a single compact row (name and net only), so the players still in the game aren't buried underneath everyone who's left." },
      { type: "improvement", text: "Rebuy buttons now offer half / full / double the night's actual buy-in instead of a fixed £10/£25/£50, on both phone and desktop." },
      { type: "improvement", text: "\"Next Level\" and the other host tools (draw seats, count chips, add player, cast to TV) moved into a new \"More\" menu on phones, out of the way of the players you're actually managing." },
    ],
  },
  {
    version: "2.12.11",
    date: "December 13, 2026",
    summary: "Balance chip on Home",
    items: [
      { type: "feature", text: "A \"You owe £X\" (or \"X owes you £X\") chip now appears on the home screen for signed-in players with an open balance, linking straight to your balance on the Me tab — no more tapping Me and scrolling past two cards to check. Doesn't show when you're all square." },
      { type: "improvement", text: "On the Me tab, the Balance card now jumps to the top (above Next Game) whenever you owe money, so it's the first thing you see." },
    ],
  },
  {
    version: "2.12.10",
    date: "December 12, 2026",
    summary: "WhatsApp chase message",
    items: [
      { type: "feature", text: "New admin button, \"Copy WhatsApp reminder\", on a game's Payments tab. It copies a ready-to-paste message listing who still owes and how much, with your payment links, so you can paste it straight into WhatsApp.", adminOnly: true },
    ],
  },
  {
    version: "2.12.9",
    date: "December 12, 2026",
    summary: "Bigger, safer settle-up buttons",
    items: [
      { type: "improvement", text: "\"I've paid\", Confirm and \"Mark Paid\" are now full-size buttons with readable text, so they're much easier to tap accurately, especially on a phone." },
      { type: "fix", text: "Reject is now a small link underneath Confirm instead of sitting right next to it, so a mis-tap can no longer reject a real payment by accident." },
      { type: "feature", text: "Confirming a payment now offers an \"Undo\" on the toast for a few seconds, in case it was tapped by mistake." },
    ],
  },
  {
    version: "2.12.8",
    date: "December 12, 2026",
    summary: "Turn on game alerts",
    items: [
      { type: "feature", text: "A \"Turn on game alerts\" card now appears on the home screen for signed-in players who don't have push notifications on yet — one tap (plus the iPhone home-screen steps if you need them). Dismiss it and it won't ask again on that device; you can still turn alerts on anytime from your profile." },
      { type: "feature", text: "Admin home now shows \"Alerts on: X of Y players\", expandable to see who has them on or off.", adminOnly: true },
    ],
  },
  {
    version: "2.12.7",
    date: "December 12, 2026",
    summary: "Full backup export",
    items: [
      { type: "feature", text: "New admin button, \"Export Everything\", downloads a zip with every game, player, payment and poll as a spreadsheet (one CSV per table) — a full backup you can keep yourself.", adminOnly: true },
      { type: "feature", text: "A weekly copy of the same backup is now saved automatically on the server, with the 8 most recent kept.", adminOnly: true },
    ],
  },
  {
    version: "2.12.6",
    date: "December 12, 2026",
    summary: "Fairer chip-mismatch fix",
    items: [
      { type: "fix", text: "If the chips don't quite add up to the buy-ins at the end of a game, the fix now splits the gap evenly across everyone at the table (a few pence/pounds each) instead of taking it all out of the biggest winner's cash-out." },
      { type: "feature", text: "When that happens, the results page now says so and shows roughly how much it was, so nobody's left wondering why their numbers moved." },
    ],
  },
  {
    version: "2.12.5",
    date: "December 12, 2026",
    summary: "Ten new achievement badges",
    items: [
      { type: "feature", text: "Ten new achievement badges to chase: Grand Slam, Bad Beat, Death March, The Regular, Dinner's On Me, Steady Hand, The Whale, Marathon Man, Clean Sweep and The Philanthropist." },
    ],
  },
  {
    version: "2.12.4",
    date: "December 12, 2026",
    summary: "Chip values, seat draw and payment handles",
    items: [
      { type: "fix", text: "Chip colours now match what's actually on the table: white 10p, red 20p, green 50p, blue £1, black £2." },
      { type: "improvement", text: "Starting a new game now defaults to a £25 buy-in and 60-minute blind levels, and the custom blind schedule now starts pre-filled with the group's usual five levels up to 50p/£1 instead of three quick ones.", adminOnly: true },
      { type: "improvement", text: "The seat draw now always deals the host in first — seat 1 and the first button — with everyone else still shuffled at random." },
      { type: "fix", text: "The \"who voted\" preview on the poll calendar now closes as soon as you let go, instead of staying on screen for several more seconds." },
      { type: "improvement", text: "Removed Revolut as a payment option — nobody was using it. Monzo and PayPal links are unaffected." },
      { type: "fix", text: "The yearly poll now offers a night before every bank holiday, not just a Sunday before a Monday one — this caught two missing dates on the 2026 and 2027 calendars, now added." },
      { type: "fix", text: "Install instructions now mention that Safari's toolbar can sit at the top or bottom of the screen, so the Share button is wherever your address bar is." },
    ],
  },
  {
    version: "2.12.3",
    date: "December 12, 2026",
    summary: "Faster pages",
    items: [
      { type: "improvement", text: "Games, Players, Rivals, Recap and the game results page all load faster, with no more blank-placeholder flash on open." },
      { type: "improvement", text: "Sharing a game's results is instant on a repeat share instead of redrawing the picture every time." },
      { type: "improvement", text: "New profile photos are shrunk automatically so they upload and load faster." },
      { type: "improvement", text: "The TV screen checks for updates less often once a game has ended, instead of forever.", adminOnly: true },
      { type: "improvement", text: "The app's server now runs in the same region as the database, cutting the delay on every page.", adminOnly: true },
    ],
  },
  {
    version: "2.12.2",
    date: "December 12, 2026",
    summary: "Deleted games are clearly marked",
    items: [
      { type: "fix", text: "Opening a deleted game now shows \"This game was deleted\" and hides the pay, \"I've paid\" and reminder buttons — standings and payment history are still there to view." },
    ],
  },
  {
    version: "2.12.1",
    date: "December 12, 2026",
    summary: "Profile link fixes",
    items: [
      { type: "fix", text: "Profile links for names with a hyphen, underscore or capital letter (like \"Jo-Jo\" or \"DJ\") now find the right player instead of showing \"no games found\", and uploading a profile photo on one of these profiles no longer creates a duplicate player." },
      { type: "fix", text: "Security: a handful of exact-name lookups (account linking, sign-up, the navbar avatar, and payment claims) no longer treat an underscore or percent sign in a player's name as a wildcard that could match a different name.", adminOnly: true },
    ],
  },
  {
    version: "2.12.0",
    date: "December 11, 2026",
    summary: "Security hardening",
    items: [
      { type: "fix", text: "Security: the password-reset page can no longer be reopened on an unlocked phone to set a new password without the old one — it only works from a genuine reset-email link.", adminOnly: true },
      { type: "fix", text: "Security: who counts as admin is decided only by the account flag in the database now, with no email shortcut left in the app's code.", adminOnly: true },
      { type: "improvement", text: "Security: added standard browser protections against clickjacking, and the site is kept out of search engine results (shared links still preview fine).", adminOnly: true },
      { type: "fix", text: "Security: the scheduled jobs' secret can no longer leak via a web address, and the login page only ever shows a fixed set of messages, never raw text from a link.", adminOnly: true },
    ],
  },
  {
    version: "2.11.0",
    date: "December 11, 2026",
    summary: "Safer photos, safer game saves",
    items: [
      { type: "fix", text: "Profile photos are now protected: only you (or Toby) can change or remove yours." },
      { type: "fix", text: "Games that finish after midnight now count for the night they started." },
      { type: "improvement", text: "Player names are now changed by Toby. Ask him if yours needs fixing." },
      { type: "fix", text: "Saving a game is now all-or-nothing: a dropped connection can't leave a game half-saved, and buy-ins must match cash-outs to the penny.", adminOnly: true },
      { type: "improvement", text: "Editing a game now has a proper date picker.", adminOnly: true },
      { type: "fix", text: "Security: photo uploads are images only (up to 5 MB), the activity log can't be faked, and phone-alert sign-ups only accept real notification services.", adminOnly: true },
    ],
  },
  {
    version: "2.10.2",
    date: "December 11, 2026",
    summary: "Site check-up: fixes and auto game-on",
    items: [
      { type: "feature", text: "Dates with 4+ yes votes in the coming week now lock in automatically each morning, and everyone gets the game-on notification." },
      { type: "fix", text: "Tapping a day twice quickly on the polls page no longer loses your vote." },
      { type: "fix", text: "Locked-in dates now show as confirmed on shared poll pictures." },
      { type: "fix", text: "Signing in from a payments link now takes you back to the Payments tab." },
      { type: "fix", text: "The phone menu closes when you change page, and Awards Night shows everyone's photo." },
      { type: "fix", text: "The results poster shows poker winnings, matching the Standings tab." },
      { type: "improvement", text: "Shared posters are made faster." },
      { type: "fix", text: "Security: player profiles can no longer be edited through the player list, and sign-in links can't redirect to other sites.", adminOnly: true },
      { type: "fix", text: "Remind unpaid: the 12-hour limit now works, and a database hiccup can no longer remind people who've paid.", adminOnly: true },
      { type: "fix", text: "Vote reminders now go to anyone who hasn't voted on the next four dates, and shared posters refresh when votes change.", adminOnly: true },
    ],
  },
  {
    version: "2.10.1",
    date: "December 11, 2026",
    summary: "Payment reminders",
    items: [
      { type: "improvement", text: "Payment reminder notifications now open the game's Payments tab, so you can mark it paid in one tap." },
      { type: "feature", text: "Remind unpaid on a game's Payments tab sends a push to losers who haven't paid, and lists who isn't on the app so you can chase them on WhatsApp.", adminOnly: true },
    ],
  },
  {
    version: "2.10.0",
    date: "December 11, 2026",
    summary: "Winners poster and quicker payments",
    items: [
      { type: "feature", text: "After a game, the results now go out as a winners poster with a link straight to that game's payments." },
      { type: "feature", text: "Game payment links open the Payments tab directly. Sign in to mark your payment as paid, and your own row is highlighted so it's easy to find." },
      { type: "feature", text: "Share results on WhatsApp sends the winners poster with the payments link, replacing the old text message.", adminOnly: true },
    ],
  },
  {
    version: "2.9.5",
    date: "December 10, 2026",
    summary: "WhatsApp poster fix",
    items: [
      { type: "fix", text: "Remind on WhatsApp no longer errors on phones: the poster is made in advance so the share menu opens straight away.", adminOnly: true },
    ],
  },
  {
    version: "2.9.4",
    date: "December 10, 2026",
    summary: "Poker night poster",
    items: [
      { type: "feature", text: "Poll links shared in WhatsApp now show a proper poker-night poster with the next four dates and how close each one is to game on." },
      { type: "feature", text: "Remind on WhatsApp now shares a poster picture with the poll link, ready to send to the group.", adminOnly: true },
    ],
  },
  {
    version: "2.9.3",
    date: "December 10, 2026",
    summary: "Better poll links in WhatsApp",
    items: [
      { category: "Polls", type: "improvement", text: "Poll links shared in WhatsApp now show their own preview: the next four dates with how many votes each has, and which ones are game on." },
      { category: "Polls", type: "improvement", text: "The WhatsApp vote reminder is neater: bold heading, spaced out, and short lines that don't wrap on a phone.", adminOnly: true },
    ],
  },
  {
    version: "2.9.2",
    date: "December 10, 2026",
    summary: "Easier phone menu",
    items: [
      { category: "Navigation", type: "improvement", text: "On phones, tap anywhere outside the menu to close it. No need to aim for the X." },
    ],
  },
  {
    version: "2.9.1",
    date: "December 10, 2026",
    summary: "Simpler vote reminders",
    items: [
      { category: "Polls", type: "improvement", text: "Vote reminders are now two simple buttons on the polls page: \"Send push reminder\" notifies everyone with the app who hasn't voted yet (at most once every 12 hours), and \"Remind on WhatsApp\" opens WhatsApp with the reminder already written: just pick the group and send.", adminOnly: true },
      { category: "Notifications", type: "feature", text: "If you haven't voted on the poll yet, you may get a nudge to pick the dates you can make. Any date with 4+ votes becomes a game." },
    ],
  },
  {
    version: "2.9.0",
    date: "December 10, 2026",
    summary: "WhatsApp vote reminders",
    items: [
      { category: "Polls", type: "feature", text: "\"Remind on WhatsApp\" on the polls page writes a ready-made nudge: the top dates so far, who's in, who still hasn't voted and the link. Tweak the wording, then open WhatsApp and pick the group.", adminOnly: true },
    ],
  },
  {
    version: "2.8.3",
    date: "December 10, 2026",
    summary: "Polls stay put when you vote",
    items: [
      { category: "Polls", type: "fix", text: "Voting on a date no longer throws the calendar back to the top (or back to the date you were linked to). The page stays where you are." },
    ],
  },
  {
    version: "2.8.2",
    date: "December 10, 2026",
    summary: "Funnier leaderboards and a simpler Get the app page",
    items: [
      { category: "Leaderboards", type: "improvement", text: "Every leaderboard now has a cheekier description, and a few got new names: Overall Winners is now The Rich List, In Form is Purple Patch, The Rock is Ice in the Veins and Cursed is Walked Under a Ladder. Each one still says exactly what it measures, and old links still work." },
      { category: "Install", type: "improvement", text: "The Get the app page now starts with two big buttons, iPhone and Android, and only shows the steps for your phone. It picks your phone for you, and you can switch with one tap." },
    ],
  },
  {
    version: "2.8.1",
    date: "December 10, 2026",
    summary: "Faster pages",
    items: [
      { category: "Speed", type: "improvement", text: "Home, Stats and player profiles now arrive with the numbers already filled in, instead of loading them after the page opens. On a phone they appear a lot sooner, especially on mobile data." },
      { category: "Speed", type: "improvement", text: "Leaderboards open quicker too, and the whole site makes far fewer trips to the database." },
      { category: "Speed", type: "improvement", text: "Saving, editing, deleting or settling a game updates these pages straight away.", adminOnly: true },
      { category: "Speed", type: "improvement", text: "Database tidy-up: access rules check the login once per request instead of once per row, and missing indexes were added. No change to who can see or edit what.", adminOnly: true },
    ],
  },
  {
    version: "2.8.0",
    date: "December 10, 2026",
    summary: "2026 Awards Night",
    items: [
      { category: "Awards", type: "feature", text: "The 2026 recap is now an Awards Night: Biggest Winner, Q4 2026 Champion, Luckiest Night, Most Improved, Iron Man, Rebuy Royalty, Comeback Kid and Felt Collector, each with a photo, the numbers and a cheeky line." },
      { category: "Awards", type: "feature", text: "Tap \"Share awards\" to send a picture of all the winners to WhatsApp." },
      { category: "Awards", type: "improvement", text: "Find it from the \"2026 in Poker\" card on the home page or the button on the Leaderboards." },
      { category: "Awards", type: "improvement", text: "Rebuys and busts are worked out from the money in and out each night, so they're a close estimate rather than an exact count." },
    ],
  },
  {
    version: "2.7.2",
    date: "December 10, 2026",
    summary: "Chart and naming fixes",
    items: [
      { category: "Leaderboards", type: "fix", text: "The Lifetime Profit chart now shows losses below the £0 line instead of as tall bars going up, and names under the bars are easier to read on phones." },
      { category: "Leaderboards", type: "fix", text: "Seasons are named the same everywhere, e.g. \"Q4 2026 · Oct–Dec\" (the home page used to say \"Autumn 2026\")." },
      { category: "Home", type: "fix", text: "The home page shows loading placeholders instead of briefly flashing zeros." },
      { category: "App", type: "improvement", text: "Every update now runs the automatic money checks on GitHub before it goes live.", adminOnly: true },
    ],
  },
  {
    version: "2.7.1",
    date: "December 10, 2026",
    summary: "Privacy fix",
    items: [
      { category: "Security", type: "fix", text: "Your email address and payment details are now private: only you and the host can see them. Everyone else still sees your name and stats as before." },
      { category: "Security", type: "fix", text: "Only the site itself can record Site Activity visits now, so the numbers can't be padded from outside.", adminOnly: true },
    ],
  },
  {
    version: "2.7.0",
    date: "December 10, 2026",
    summary: "Sign in nudge, TV QR code and money checks",
    items: [
      { category: "Me", type: "feature", text: "If you're not signed in, a small card now offers to sign you in so you can vote, RSVP, see what you owe and track your stats. After signing in you land back on the page you were on. \"Not now\" hides it for a week." },
      { category: "Live table", type: "feature", text: "The TV sheet shows a QR code of the TV link: scan it with the TV's browser or a phone to open the big-screen view.", adminOnly: true },
      { category: "Payments", type: "improvement", text: "Behind the scenes: 71 automatic checks now cover the money maths (who owes whom, chip counts, buy-in corrections, blind schedules and season standings), so future updates can't quietly get the numbers wrong." },
    ],
  },
  {
    version: "2.6.1",
    date: "December 10, 2026",
    summary: "Admin page fix",
    items: [
      { category: "Admin", type: "fix", text: "The Admin page loads again. The new live-game card was crashing it, which also hid the links to every admin tool.", adminOnly: true },
      { category: "Admin", type: "fix", text: "Site Activity counts real people only: bots, link previews and test browsers no longer show up as new visitors (past ones are hidden too).", adminOnly: true },
      { category: "Admin", type: "improvement", text: "Site Activity groups by person: visits from a phone before someone signed in on it now count towards them, and devices nobody has signed in on are shown separately as \"iPhone · Safari\" and so on.", adminOnly: true },
    ],
  },
  {
    version: "2.6.0",
    date: "December 9, 2026",
    summary: "One-handed live table, fix-anything event log, admin home",
    items: [
      { category: "Games", type: "improvement", text: "The live table is built for one hand on a phone: bigger buttons, a bottom bar with the clock, Add player and a More menu, and every bust or rebuy can be undone straight from the pop-up.", adminOnly: true },
      { category: "Games", type: "feature", text: "Fix mistakes from the event log: tap any rebuy, buy-in or bust to remove it, change the amount or un-bust. The correction is logged rather than quietly erased.", adminOnly: true },
      { category: "Games", type: "fix", text: "The crown on the live table is gone. It was going to whoever had bought in the most, which was usually the night's biggest loser.", adminOnly: true },
      { category: "Admin", type: "feature", text: "The Admin page is now a home screen: money owed both ways, payments waiting for you to confirm, the next poll and its RSVPs, and the live or next game, all in one place.", adminOnly: true },
    ],
  },
  {
    version: "2.5.0",
    date: "December 9, 2026",
    summary: "Seasons, TV mode and a self-running blind clock",
    items: [
      { category: "Leaderboards", type: "feature", text: "Seasons: every quarter and every year now has its own standings, with a Leading badge while it's on and a Champion once it's over. Switch seasons at the top of the Leaderboards." },
      { category: "Profiles", type: "feature", text: "Trophy cabinet: season titles you've won show on your profile, and the yearly recap now crowns each season's champion." },
      { category: "Home", type: "improvement", text: "The home page now leads with what matters: the live game, or the next game and whether you're in. Then your own stats and the current season race." },
      { category: "Me", type: "feature", text: "The Me tab is now your dashboard: the next game with one-tap RSVP, what you owe or are owed, and your recent form. Settings are still there underneath." },
      { category: "Badges", type: "feature", text: "Badges earned on the night are celebrated on the results screen and the game page, and you'll get a notification when a game you unlocked something in is settled." },
      { category: "Games", type: "feature", text: "TV mode: a big-screen view of the clock, blinds and who's still in, which keeps the screen awake. Open the TV link on a smart TV, or cast it from Chrome." },
      { category: "Games", type: "feature", text: "Blind schedules that run themselves: plan the levels (or just double every few minutes up to a cap), add breaks, and the clock moves on by itself, even if the phone was asleep.", adminOnly: true },
      { category: "Welcome", type: "improvement", text: "New here? Your profile and Me tab now show a proper welcome instead of empty charts." },
    ],
  },
  {
    version: "2.4.0",
    date: "December 9, 2026",
    summary: "Share your results, faster game setup",
    items: [
      { category: "Games", type: "feature", text: "Share the night's results as a picture: tap Share results on any finished game to send a ranked results card straight to WhatsApp." },
      { category: "Design", type: "improvement", text: "Money looks the same everywhere: losses show as −£25.00, wins as +£75.00, and big numbers get commas." },
      { category: "Design", type: "improvement", text: "Pages show a neat outline of what's coming while they load, instead of flashing loading text." },
      { category: "Games", type: "feature", text: "Same as last time: set up a new game in one tap with last game's players, blinds, timer, buy-in and venue. Players who RSVP'd yes are ticked automatically.", adminOnly: true },
      { category: "Games", type: "fix", text: "The live table no longer crowns whoever has bought in the most as the chip leader; it now says who has the most in.", adminOnly: true },
    ],
  },
  {
    version: "2.3.0",
    date: "December 9, 2026",
    summary: "New game-night sounds",
    items: [
      { category: "Sound", type: "improvement", text: "All-new sounds recorded from real chips and cards: stacking chips for buy-ins, a handful pushed in for rebuys, cards mucked when someone busts, a chip cascade when you cash out in profit, and a proper shuffle to start the night." },
      { category: "Sound", type: "fix", text: "Sounds no longer get cut off part-way through, play instantly instead of lagging, and are no longer all at full blast on iPhone." },
      { category: "Sound", type: "feature", text: "New sound settings: mute or set the volume per device, and it's remembered. Keep the TV loud and your phone quiet." },
      { category: "Sound", type: "feature", text: "A soft bell one minute before the blinds go up, and a countdown for the last five seconds." },
      { category: "Sound", type: "feature", text: "The seat draw has its own soundtrack: a rattle while seats are drawn, a card for each seat and a chime for the dealer." },
      { category: "Sound", type: "feature", text: "Watching a game live? You'll hear busts, rebuys, players joining and the blinds going up as they happen (tap the speaker to turn it on or off)." },
      { category: "Sound", type: "feature", text: "Sounds for pausing and resuming the clock, a late player joining, and the chip counter, including a chime when the count balances.", adminOnly: true },
    ],
  },
  {
    version: "2.2.0",
    date: "December 6, 2026",
    summary: "Settle up in the app, rivalries, link previews and new host tools",
    items: [
      { category: "Payments", type: "feature", text: "Paid what you owe? Tap \"I've paid\" on the game or on your Account page. Toby gets a notification and confirms it, and you won't get \"you owe\" reminders for that game while it's waiting." },
      { category: "Payments", type: "feature", text: "Your Account page now shows one running total of what you owe or are owed across every unsettled game, with a per-game breakdown and payment links." },
      { category: "Payments", type: "feature", text: "You'll get a \"You've been paid\" notification when the host pays out your winnings." },
      { category: "Payments", type: "feature", text: "New Payouts screen (Admin → Payouts) lists every winner you owe, with a Pay with PayPal button that opens their PayPal.me link with the amount filled in, then Mark paid. Progress shows as \"3 of 5 paid\".", adminOnly: true },
      { category: "Payments", type: "feature", text: "Pending \"I've paid\" claims appear on the game page and in the admin hub to confirm or reject.", adminOnly: true },
      { category: "Rivals", type: "feature", text: "New head-to-head page: pick any two players to see the games you've played together, who finished ahead more often, the biggest swing and a running chart." },
      { category: "Rivals", type: "feature", text: "Profiles now show your best opponent and your nemesis, linking straight to the head-to-head." },
      { category: "Sharing", type: "feature", text: "Links shared in WhatsApp now show a picture card: game results with the winner and top finishers, player profiles with their lifetime stats, and yearly recaps." },
      { category: "Notifications", type: "feature", text: "\"I'm in\" and \"I'm out\" buttons right on the weekend reminder and \"Game on\" notifications (Android). On iPhone, tapping the notification opens that weekend in the calendar." },
      { category: "Notifications", type: "feature", text: "Choose which notifications you get on your Account page: weekend reminders, game confirmed, results, money owed and game day." },
      { category: "Notifications", type: "feature", text: "New \"Poker tonight\" reminder on the morning of a confirmed game, with how many are in so far." },
      { category: "Live table", type: "feature", text: "Chip counter at cash-out: enter chip counts by colour and it works out each player's £, flagging any difference from the pot before settling.", adminOnly: true },
      { category: "Live table", type: "feature", text: "Seat draw: randomly draws seats and the dealer order with a reveal big enough for the TV, and it shows on the spectator view too." },
      { category: "Install", type: "improvement", text: "Easier iPhone install: opened the link from WhatsApp, Instagram or another app? An Open in Safari button takes you straight there. Chrome, Edge and Firefox on iPhone get their own steps instead of being sent to Safari." },
      { category: "Install", type: "improvement", text: "The install guide now shows a little picture of each button to tap, plus a one-off tip that puts Add to Home Screen at the top of the Share menu." },
      { category: "Calendar", type: "improvement", text: "Dates confirmed on the calendar now appear in the subscribable calendar feed." },
      { category: "Admin", type: "fix", text: "Add Player is now admin-only: the button is hidden for everyone else and the page itself is blocked.", adminOnly: true },
      { category: "Admin", type: "fix", text: "The year-in-review banner on the dashboard now appears reliably once games have loaded.", adminOnly: true },
    ],
  },
  {
    version: "2.1.0",
    date: "December 5, 2026",
    summary: "Watch games live, eight new leaderboards and a steadier live table",
    items: [
      { category: "Live table", type: "feature", text: "Follow a running game from your phone: stacks, rebuys, busts, the blind level and a ticking clock. Look for the \"Game on now\" banner or the LIVE badge." },
      { category: "Live table", type: "fix", text: "The blind timer now stays accurate when the screen sleeps or you switch apps, and carries on after a reload or on another device." },
      { category: "Live table", type: "improvement", text: "The host's screen stays awake while a game is on the table.", adminOnly: true },
      { category: "Live table", type: "feature", text: "Late arrivals can be added mid-game with their own buy-in.", adminOnly: true },
      { category: "Live table", type: "improvement", text: "£25 buy-in preset, +£25 rebuy, and buy-in sliders in £5 steps with arrow buttons either side.", adminOnly: true },
      { category: "Live table", type: "feature", text: "Test games: run the full live flow to try things out without anything touching real stats, history or settlements (Admin → Test Games).", adminOnly: true },
      { category: "Leaderboards", type: "feature", text: "Eight new boards: Jackpot Night, Hedge Fund, Bread Winner, On a Heater, In Form, Lazarus, The Rock and Cursed." },
      { category: "Leaderboards", type: "feature", text: "The end-of-game screen shows a Leaderboard Shake-up: everyone's new rank on every board and how many places they moved." },
      { category: "Navigation", type: "improvement", text: "Back links now take you back to wherever you came from, and a \"Live game on\" strip sits above the phone tabs while a game is running." },
      { category: "Navigation", type: "improvement", text: "Stats is in the top bar, and What's New, Account Settings and Install the App are in the account menu." },
      { category: "Navigation", type: "feature", text: "New admin hub that gathers every admin tool in one place.", adminOnly: true },
      { category: "Speed", type: "improvement", text: "Pages load faster: player photos are about 100 times smaller and pages make fewer trips to the database." },
      { category: "Install", type: "fix", text: "iPhone install steps updated for the latest Safari (Share → View More → Add to Home Screen)." },
    ],
  },
  {
    version: "2.0.0",
    date: "December 3, 2026",
    summary: "Install the site as an app and get notifications",
    items: [
      { category: "App", type: "feature", text: "Add Poker Tracker to your home screen and it opens like an app. The Install page walks you through it on iPhone and Android." },
      { category: "App", type: "feature", text: "Push notifications: turn them on from your Account page. You'll hear about upcoming poker weekends, confirmed dates, results and anything you owe." },
      { category: "App", type: "improvement", text: "Works better on a phone: a bottom tab bar, pull down to refresh, a proper offline page, and a prompt when a new version is ready." },
      { category: "Calendar", type: "feature", text: "A reminder the Monday before a poker weekend if you haven't picked your days yet." },
      { category: "Calendar", type: "feature", text: "Long-press a date on the calendar to confirm it; everyone gets a \"Game on\" notification.", adminOnly: true },
      { category: "Payments", type: "feature", text: "A weekly \"you owe\" reminder while a balance is outstanding, and a \"Results are in\" notification when a game is settled." },
      { category: "Live table", type: "feature", text: "Live games save to the cloud as you go, so a closed tab or flat battery no longer loses the game, and it can be resumed on another device.", adminOnly: true },
      { category: "Stats", type: "fix", text: "Dates and durations display consistently everywhere, and rate-based awards need at least 3 sessions." },
      { category: "Security", type: "fix", text: "Tightened who can change the player list and old records in the database.", adminOnly: true },
    ],
  },
  {
    version: "1.7.7",
    date: "June 25, 2026",
    summary: "Rolling 6-month calendar and simpler RSVPs",
    items: [
      { category: "Calendar", type: "feature", text: "The yearly calendar is now a rolling 6-month 'Rolling Poll'. It automatically shows exactly six months ahead, cleanly spanning year boundaries." },
      { category: "Calendar", type: "improvement", text: "Voting is now a binary 'Yes' toggle. 'Maybe' and 'No' options have been removed for simplicity." },
      { category: "Calendar", type: "improvement", text: "The upcoming games banner now lists the actual names of the players who have RSVP'd yes." },
      { category: "Calendar", type: "fix", text: "Fixed an issue where RSVP'd players were sometimes displayed as 'Unknown'." },
      { category: "Calendar", type: "improvement", text: "Admins are now proactively prompted to initialize new years when the rolling window starts looking into uninitialized territory.", adminOnly: true },
    ],
  },
  {
    version: "1.7.6",
    date: "June 1, 2026",
    summary: "Pages no longer flash old numbers before settling on the right ones",
    items: [
      { category: "Design", type: "fix", text: "Most pages briefly showed stale figures — older session counts, lower lifetime totals, wrong 'Unsettled' badges — before snapping to the correct values a moment after loading. Pages now show a brief loading shimmer and paint the real numbers once, so nothing flickers between wrong and right." },
      { category: "Design", type: "improvement", text: "The dashboard's chip-stack chart now drops into place a single time with the real data, instead of animating the seed data and then re-animating after the live numbers arrive." },
      { category: "Design", type: "improvement", text: "After the first data page loads, moving between the dashboard, games, stats, players, and profiles renders instantly from a shared in-memory cache — no repeat loading shimmer.", adminOnly: true },
    ],
  },
  {
    version: "1.7.5",
    date: "May 24, 2026",
    summary: "Polls page no longer hangs on skeleton cards; anon visitors get a prompt to log in for upcoming games",
    items: [
      { category: "Calendar", type: "fix", text: "Polls page would sometimes stay stuck on its skeleton cards until you refreshed — a query error was swallowed before the loading flag could clear. Now the page always finishes loading, even if a fetch fails." },
      { category: "Calendar", type: "feature", text: "Anonymous visitors landing on the dashboard with a confirmed game in the next 7 days now see a 'Game on — log in to RSVP' banner that deep-links to the login page." },
    ],
  },
  {
    version: "1.7.4",
    date: "May 24, 2026",
    summary: "Dashboard nudges non-voters once a game day is confirmed",
    items: [
      { category: "Calendar", type: "feature", text: "Dashboard now shows a yellow 'RSVP needed' banner to anyone who hasn't voted on a confirmed game day inside the next 7 days. Saying yes, maybe, or no all dismiss it — silence does not." },
    ],
  },
  {
    version: "1.7.3",
    date: "May 24, 2026",
    summary: "Retired chip-stack photos on historic games",
    items: [
      { category: "Design", type: "improvement", text: "Removed the chip-stack photo panel from historic game pages. The end-of-game chip-mismatch check already forces buy-ins and cash-outs to reconcile before a game can be finalised, so the photo evidence was no longer earning its keep." },
    ],
  },
  {
    version: "1.7.2",
    date: "May 24, 2026",
    summary: "One poll per month, auto-created at game-end, spanning the calendar boundary",
    items: [
      { category: "Calendar", type: "feature", text: "Ending a live game now auto-creates the next month's poll. It spans two weekends — the last weekend of the current month and the first weekend of the next — so the group has one rolling poll with built-in flex around the calendar boundary." },
      { category: "Calendar", type: "improvement", text: "Each weekend in a poll offers Friday and Saturday by default. Sunday only appears when the following Monday is a UK bank holiday, so we never accidentally suggest a school-night start." },
      { category: "Calendar", type: "improvement", text: "Verdict logic is now per-option: the cron looks at every still-future date in a poll, picks the leading one, and only confirms/cancels when that date is inside the 7-day window. A poll spanning two weekends can lock the early option early or wait for votes on the later one." },
      { category: "Calendar", type: "improvement", text: "The daily housekeeping cron no longer auto-creates polls — creation only happens at game-end or when an admin makes one by hand. Removes the empty-scaffold polls that were appearing once a day.", adminOnly: true },
    ],
  },
  {
    version: "1.7.1",
    date: "May 24, 2026",
    summary: "Polls decide themselves a week ahead — and stay open for late RSVPs",
    items: [
      { category: "Calendar", type: "improvement", text: "Polls now get a verdict 1 week before game day instead of waiting until 24 hours out: whichever date has the most yes votes is locked in automatically, provided at least 4 people have said yes to it." },
      { category: "Calendar", type: "improvement", text: "Polls that don't hit the 4-yes threshold by 1 week out get cancelled at the same time — no more silent under-quorum drift right up to the day before." },
      { category: "Calendar", type: "feature", text: "Once a date is confirmed, you can still RSVP yes/maybe/no on it — handy for last-minute joiners. The other dates lock so the verdict can't flip." },
      { category: "Calendar", type: "fix", text: "Auto-created scaffold polls with no dates populated are no longer cancelled by the housekeeping cron — they just stay open until an admin fills them in.", adminOnly: true },
    ],
  },
  {
    version: "1.7.0",
    date: "May 18, 2026",
    summary: "Pay-now buttons, achievements, yearly recap, and a heap of admin tooling",
    items: [
      // Settlement / money
      { category: "Payments", type: "feature", text: "One-tap pay buttons on every settlement row — Revolut, Monzo, and PayPal links with the exact amount pre-filled. Set your handles in Account → Payment handles." },
      { category: "Payments", type: "feature", text: "Running balance ledger on every profile shows how much you still owe Toby (or vice versa) across every game, with a per-session breakdown." },
      { category: "Payments", type: "improvement", text: "Settled rows now show 'Paid 2h ago · by Toby' so it's obvious who marked the tick and when. Pay buttons disappear once a row is settled so you don't accidentally double-pay." },
      { category: "Payments", type: "feature", text: "Admin dashboard banner sums all outstanding balances across the table — 'they owe you £X / you owe £Y' with one tap to /players.", adminOnly: true },
      // Profiles / engagement
      { category: "Profiles", type: "feature", text: "Achievements grid: 11 stackable badges including Hat Trick, Five-Timer, Big Spender, Comeback Kid, and Centurion. Locked badges show a progress bar so you can see how close you are." },
      { category: "Profiles", type: "feature", text: "Personal Bests section: biggest win + loss with the night they happened, longest win and losing streaks, debut date." },
      // Game-night UX
      { category: "Live table", type: "feature", text: "Photos can now be attached to a specific player — tap their avatar in the Photos panel to upload a chip-stack shot tagged to them. General shots for food and table scenes still work the same way." },
      { category: "Live table", type: "feature", text: "Sound pack — distinct synth cues for bust (sad descending two-tone), rebuy (ka-ching), level-up (cascade), and game finalize (arpeggio). Same mute toggle as before." },
      { category: "Live table", type: "fix", text: "Live game state now survives a hard refresh — buy-ins, busts, rebuys, the event log, and the timer all restore from sessionStorage. Marathon games past midnight no longer get wiped." },
      // Scheduling
      { category: "Calendar", type: "feature", text: "iCal feed at /api/calendar.ics — subscribe from any calendar app to get confirmed game nights + historical sessions automatically." },
      { category: "Calendar", type: "feature", text: "Daily housekeeping cron auto-cancels under-quorum polls inside the 24h window and auto-creates polls for the next first/last weekend of each month so you never have to remember." },
      { category: "Calendar", type: "feature", text: "Weekly settlement-reminder cron posts a Discord/Slack summary of debts older than a week.", adminOnly: true },
      // Admin
      { category: "Admin", type: "feature", text: "Private per-game notes panel on every history page — context, disputes, anything worth remembering. Admin-only.", adminOnly: true },
      { category: "Admin", type: "feature", text: "/admin/restore page — soft-deleted games show up here for one-click restore instead of being gone forever.", adminOnly: true },
      { category: "Admin", type: "feature", text: "/admin/merge page — collapse duplicate name variants (toby/Toby/tobby) into one canonical entry. Detects case-different duplicates and suggests them.", adminOnly: true },
      { category: "Admin", type: "feature", text: "Audit log captures every admin mutation (delete, restore, edit, mark-paid, alias add).", adminOnly: true },
      // Engagement / recap
      { category: "Recap", type: "feature", text: "Yearly recap page at /recap/<year> — totals, Money Printer / The Pit / Furniture / Foodie cards, single-night peaks, year-end leaderboard. Auto-surfaces on the dashboard during December and for the prior year Jan–Nov." },
      // Mobile / PWA
      { category: "Mobile", type: "feature", text: "Installable as a PWA — Add to Home Screen on iOS / Android. Service worker pre-caches the offline shell so a flaky connection at the table doesn't dump you onto the dino page." },
      // Smaller fixes from the site review
      { category: "Design", type: "fix", text: "New signups now show up immediately on the players roster and the dashboard player count, not just after they've played a session." },
      { category: "Design", type: "fix", text: "Finalized-game results table on portrait phones now scrolls horizontally instead of cramming all five columns into one width." },
      { category: "Design", type: "fix", text: "Dashboard 'Probably Cheating', 'Mortgage Material', etc. now derive their leader names from real data — they were previously hard-coded and could lie after a new session." },
      { category: "Design", type: "improvement", text: "Settlement model rephrased internally — admin and food payer are now separable concepts even though they're the same person today, paving the way for a future where someone else hosts." },
      { category: "Design", type: "fix", text: "Player names with double-spaces or trailing hyphens are now rejected at signup — was rendering oddly across the site." },
      { category: "Design", type: "fix", text: "Long player names wrap to two lines instead of being truncated mid-word on the roster." },
      { category: "Design", type: "improvement", text: "Avatar upload now validates MIME type + size client-side so users get an instant error instead of a silent storage rejection." },
      { category: "Design", type: "fix", text: "Dashboard 'Open Poll' banner now routes to the polls list when multiple polls are open, rather than burying the others behind a single deep link." },
      { category: "Design", type: "fix", text: "Poll detail page now shows voter chips for Maybe and No, not just Yes." },
    ],
  },
  {
    version: "1.6.6",
    date: "May 8, 2026",
    summary: "Single end-of-night transfer per player — no more upfront buy-in transfers",
    items: [
      { category: "Payments", type: "breaking", text: "Buy-ins are no longer transferred upfront during the game. Track rebuys in-app as normal — at the end you'll have one number per player, settled with Toby in a single transfer either way." },
      { category: "Payments", type: "improvement", text: "Each settlement row total = Cash-out − Buy-in − Food. Negative means you pay Toby, positive means Toby pays you. Same number that's been in the breakdown all along, just now it's the headline figure." },
      { category: "Payments", type: "improvement", text: "One row per player on the settlement page — no more split owing/receiving rows for the same person. Cleaner to scan and one Mark Paid tick per player covers the whole night." },
    ],
  },
  {
    version: "1.6.5",
    date: "May 8, 2026",
    summary: "Admin-only Site Activity panel — see who's visiting and when",
    items: [
      { category: "Admin", type: "feature", text: "New Site Activity panel for admins: a grouped list of every visitor (signed-in or anonymous) with last-seen timestamp and visit count. Click a visitor to see their full page-by-page history.", adminOnly: true },
      { category: "Admin", type: "feature", text: "Site Activity entry point lives next to Account Settings on the admin's own profile and is invisible to everyone else.", adminOnly: true },
      { category: "Admin", type: "feature", text: "Anonymous visitors are tracked via a long-lived cookie so their sessions group into a single visitor entry instead of fragmenting per-page.", adminOnly: true },
      { category: "Admin", type: "improvement", text: "Visit logging is rate-limited to once per path per visitor per minute so a heavy navigation session doesn't spam the table.", adminOnly: true },
    ],
  },
  {
    version: "1.6.4",
    date: "May 8, 2026",
    summary: "Profile is your home — picture, name, and settings all in one place",
    items: [
      { category: "Profiles", type: "fix", text: "Profile-picture upload + frame controls now actually appear on your own profile once your account is linked to a player name — auth check was looking in the wrong storage and never saw your session" },
      { category: "Profiles", type: "improvement", text: "Navbar dropdown 'Account Settings' is now 'Profile' and takes you straight to your own profile page (where the avatar editor lives)" },
      { category: "Profiles", type: "improvement", text: "Account Settings (player name, password, logout) reachable via a button on your profile when you're viewing your own page" },
      { category: "Profiles", type: "improvement", text: "Failed avatar uploads now log the underlying Supabase error to the console instead of silently swallowing it" },
    ],
  },
  {
    version: "1.6.3",
    date: "May 8, 2026",
    summary: "Settlement reflects upfront buy-in transfers — only food and cash-out are settled at game end",
    items: [
      { category: "Payments", type: "breaking", text: "Buy-ins (and rebuys) are now transferred to Toby up front during the game via the existing rebuy flow — by game end the only outstanding amounts are food owed to Toby and cash-out owed back to you" },
      { category: "Payments", type: "improvement", text: "Settlement total per player is now Cash-out − Food (since buy-in is already paid). One row per player: receive if cash-out beats food, owe the difference if not" },
      { category: "Payments", type: "improvement", text: "Row breakdown shows Buy-in · Cash-out · Food so the upfront transfer stays visible alongside what's still pending" },
    ],
  },
  {
    version: "1.6.2",
    date: "May 8, 2026",
    summary: "Settlement clarity — winners get a payout row, food nets against winnings, paid status visible to everyone",
    items: [
      { category: "Payments", type: "fix", text: "Winners' food cost is now absorbed by their winnings — if you walked away up more than your food share, you no longer appear as 'owing' anything" },
      { category: "Payments", type: "feature", text: "Settlement section now shows a green row per winner with how much they're owed back from the pot (e.g. 'Won £25 − Food £11.80')" },
      { category: "Payments", type: "improvement", text: "Game only flips to 'Settled' once both directions are ticked — every loser has paid AND every winner has been paid out" },
      { category: "Payments", type: "fix", text: "Paid / Owing badges are now visible to every player, not just the admin — shared state lives in Supabase instead of the admin's browser" },
      { category: "Payments", type: "improvement", text: "Mark Paid button shows a spinner while the toggle is in flight and reverts on failure (e.g. lost connection)" },
      { category: "Payments", type: "breaking", text: "Existing localStorage 'paid' marks were not migrated — admin will need to re-tick any games marked paid before this update", adminOnly: true },
      { category: "Payments", type: "feature", text: "New game_settlements Supabase table backs paid state, with admin-only write RLS as defence-in-depth", adminOnly: true },
    ],
  },
  {
    version: "1.6.1",
    date: "May 7, 2026",
    summary: "Mobile polish pass — readable winners, breathable layouts, fewer mystery buttons",
    items: [
      // ---- Dashboard --------------------------------------------------------
      { category: "Home", type: "improvement", text: "Removed the 'Dashboard' title and date strip — phones get more room for the cards below" },
      { category: "Home", type: "improvement", text: "Top stat cards line up at the same height again — long labels like 'Total Volume' no longer wrap and stretch one card" },
      { category: "Home", type: "improvement", text: "Marquee row of player superlatives now auto-scrolls on phones too; pause-on-touch lets you swipe through it" },
      { category: "Home", type: "improvement", text: "Recent panel is back on mobile — stacks below the lifetime profit chart with a scroll inside" },
      { category: "Home", type: "improvement", text: "Lifetime profit chart pans horizontally on phones so all eight player names stay readable" },
      { category: "Home", type: "fix", text: "Recent winner now leads with the cash-out figure (e.g. £81.50) and shows the profit underneath — was easy to read the £56.50 net as a final stack" },
      { category: "Home", type: "fix", text: "Live-game button now only shows when there's actually a live game today — opening a poll no longer made it appear" },
      { category: "Home", type: "improvement", text: "Live-game button renamed 'Join Live Game' so it works for everyone, not just the host" },

      // ---- Leaderboards + Profile ------------------------------------------
      { category: "Leaderboards", type: "fix", text: "Top-3 podium names get their own row on mobile — no more truncated 'Tris…' between the rank and win-rate columns" },
      { category: "Leaderboards", type: "fix", text: "Profile picture editing locked to the linked account's owner (or admin) so randoms can't overwrite someone else's photo" },
      { category: "Leaderboards", type: "improvement", text: "'Net' / 'Net Profit' labels renamed to 'Profit' across the app for consistency" },

      // ---- Settlement + History --------------------------------------------
      { category: "Payments", type: "fix", text: "Settlement breakdown ('Poker £X + Food £Y') now sits on its own row on mobile so it stops overlapping 'owes Toby'" },
      { category: "Payments", type: "fix", text: "Historic results totals strip — Buy-ins, Food and Pot get proper spacing on mobile and stop crowding each other" },
      { category: "Payments", type: "improvement", text: "Winner column on the games list shows cash-out + profit so the headline number matches what people walked away with" },

      // ---- Polls -----------------------------------------------------------
      { category: "Polls", type: "fix", text: "Polls page now loads the existing poll first time on mobile — no more empty list until you pull-to-refresh" },
    ],
  },
  {
    version: "1.6.0",
    date: "May 6, 2026",
    summary: "Big drop — accounts, polls, player linking, and a settlement rework",
    items: [
      // ---- Brand + Navbar ---------------------------------------------------
      { category: "Brand + Navigation", type: "improvement", text: "New navbar layout: brand left, links centred, status chips right — easier to scan" },
      { category: "Brand + Navigation", type: "feature", text: "Custom poker-chip logo with subtle breathing glow and shimmering gradient wordmark — spins on hover" },
      { category: "Brand + Navigation", type: "improvement", text: "Account chip now shows your avatar + name, with a chevron and admin shield where applicable" },
      { category: "Brand + Navigation", type: "feature", text: "Account dropdown opens with profile header (avatar, name, email) and animated reveal" },
      { category: "Brand + Navigation", type: "improvement", text: "Active nav link gets a glowing dot that slides between tabs as you navigate" },
      { category: "Brand + Navigation", type: "fix", text: "LIVE badge no longer lingers past the day the game was actually played — stale entries clear automatically" },

      // ---- Player Linking ---------------------------------------------------
      { category: "Players", type: "feature", text: "Verified badges on player profiles and the roster when a registered user owns the name" },
      { category: "Players", type: "feature", text: "Account page now shows a 'Your Profile' card linking to your historical stats" },
      { category: "Players", type: "feature", text: "Signup detects whether your chosen name has historical sessions and shows the count" },
      { category: "Players", type: "improvement", text: "(You) badge highlights your own profile when viewing it" },

      // ---- Game Polls + RSVPs ----------------------------------------------
      { category: "Game Polls + RSVPs", type: "feature", text: "Game polls — RSVP Yes/Maybe/No per day for an upcoming weekend" },
      { category: "Game Polls + RSVPs", type: "feature", text: "Confirmed games show 'Add to Google Calendar' and '.ics download' buttons" },
      { category: "Game Polls + RSVPs", type: "feature", text: "Share-to-WhatsApp button on every poll opens WhatsApp with a pre-typed message for your group" },
      { category: "Game Polls + RSVPs", type: "feature", text: "Dashboard banner surfaces unresponded polls and upcoming confirmed games" },
      { category: "Game Polls + RSVPs", type: "feature", text: "Polls list page at /games/poll showing every past and current poll" },
      { category: "Game Polls + RSVPs", type: "improvement", text: "Vote chips show who said yes/maybe/no per option, not just totals" },
      { category: "Game Polls + RSVPs", type: "feature", text: "Polls restricted to first and last weekend of each month (with manual override)", adminOnly: true },
      { category: "Game Polls + RSVPs", type: "feature", text: "Auto-detects UK bank holidays — Sunday offered when the following Monday is a bank holiday", adminOnly: true },
      { category: "Game Polls + RSVPs", type: "feature", text: "Force re-poll flow when confirmed yeses drop below the minimum (default 4)", adminOnly: true },
      { category: "Game Polls + RSVPs", type: "feature", text: "Post-login modal pops up if there's an open poll you haven't voted on yet — quick-vote chips inline" },

      // ---- Accounts + Authentication ---------------------------------------
      { category: "Accounts + Authentication", type: "feature", text: "Create your own account with a player name and password" },
      { category: "Accounts + Authentication", type: "feature", text: "Account page: edit player name, change password, log out" },
      { category: "Accounts + Authentication", type: "feature", text: "Forgot password / password reset flow via email" },
      { category: "Accounts + Authentication", type: "feature", text: "Email confirmation handled gracefully on signup ('Check your inbox')" },
      { category: "Accounts + Authentication", type: "feature", text: "Navbar shows player name with dropdown for Account Settings and Logout" },
      { category: "Accounts + Authentication", type: "feature", text: "Mobile menu now includes auth controls so phone users can log in/out without scrolling" },
      { category: "Accounts + Authentication", type: "improvement", text: "Player name validation (2–24 characters, case-insensitive uniqueness)" },
      { category: "Accounts + Authentication", type: "improvement", text: "Password validation (8+ characters, must include letter and number)" },
      { category: "Accounts + Authentication", type: "improvement", text: "Login error messages translated from raw Supabase strings to actionable hints" },
      { category: "Accounts + Authentication", type: "improvement", text: "Logged-in users redirected away from /login and /signup automatically" },
      { category: "Accounts + Authentication", type: "improvement", text: "Account page uses skeleton loader instead of a flash of empty state" },
      { category: "Accounts + Authentication", type: "feature", text: "Two roles — admin and player — with admin-only gates on game creation, polls, settlement, and edits", adminOnly: true },
      { category: "Accounts + Authentication", type: "fix", text: "Auto-create user profile row on first account-page visit if the auth-trigger hasn't fired", adminOnly: true },

      // ---- Settlement + Mobile polish --------------------------------------
      { category: "Settlement + Mobile", type: "feature", text: "Settlement system redesigned: all poker payments now flow to admin instead of peer-to-peer" },
      { category: "Settlement + Mobile", type: "feature", text: "Tick off settlements one player at a time — game auto-marks settled when everyone has paid" },
      { category: "Settlement + Mobile", type: "feature", text: "Changelog page to track version history and updates" },
      { category: "Settlement + Mobile", type: "improvement", text: "Settlement card readability — clearer breakdown of poker loss vs food spend, lighter sub-text" },
      { category: "Settlement + Mobile", type: "improvement", text: "Mobile responsiveness: collapsible game sections default collapsed on mobile" },
      { category: "Settlement + Mobile", type: "improvement", text: "Mobile scaling: fixed font sizes and card layouts for 375px viewports" },
      { category: "Settlement + Mobile", type: "improvement", text: "Player profile pictures now display in game history and settlement cards" },
      { category: "Settlement + Mobile", type: "improvement", text: "Profile page: replaced VPIP with Avg Buy-In statistic" },
      { category: "Settlement + Mobile", type: "improvement", text: "Head-to-Head section: display net profit/loss against each opponent" },
      { category: "Settlement + Mobile", type: "improvement", text: "Modal dialogs scroll on short mobile viewports instead of clipping" },
      { category: "Settlement + Mobile", type: "improvement", text: "Profile picture centered properly on mobile profile pages" },
      { category: "Settlement + Mobile", type: "fix", text: "Settlement no longer adds winners' poker net to the amount they owe — winners only owe for food" },
      { category: "Settlement + Mobile", type: "fix", text: "Profile name and 'OWES TOBY' label now visually distinct" },
      { category: "Settlement + Mobile", type: "breaking", text: "Removed Blinds and Venue cards from historical game summary (redundant with main heading)" },
      { category: "Settlement + Mobile", type: "feature", text: "Reset button on a settled game lets admins re-open it if it was marked too early", adminOnly: true },
      { category: "Settlement + Mobile", type: "feature", text: "Edit and delete games with admin-only access via localStorage overlay", adminOnly: true },
      { category: "Settlement + Mobile", type: "feature", text: "Blind structure templates: save and reuse custom blind schedules", adminOnly: true },
    ],
  },
  {
    version: "1.2.0",
    date: "April 15, 2026",
    summary: "Live game tracking essentials",
    items: [
      { type: "feature", text: "Food expense tracking separate from poker settlement" },
      { type: "improvement", text: "Leaderboard categories and player rankings" },
      { type: "fix", text: "Fixed chip stack animation physics on dashboard" },
      { type: "feature", text: "Blind timer with level progression and keyboard shortcuts", adminOnly: true },
      { type: "feature", text: "Rebuy tracking during live games", adminOnly: true },
    ],
  },
  {
    version: "1.1.0",
    date: "March 1, 2026",
    summary: "Visual polish + dashboard",
    items: [
      { type: "feature", text: "Player avatar upload and custom cropping" },
      { type: "feature", text: "Game statistics dashboard with profit charts" },
      { type: "improvement", text: "Enhanced player profiles with lifetime stats" },
    ],
  },
  {
    version: "1.0.0",
    date: "February 1, 2026",
    summary: "Initial release",
    items: [
      { type: "feature", text: "Initial Poker Tracker release" },
      { type: "feature", text: "Live game tracking with buy-ins, cash-outs, and settlement" },
      { type: "feature", text: "Game history and player leaderboards" },
      { type: "feature", text: "Premium dark theme with neon green accents" },
    ],
  },
];
