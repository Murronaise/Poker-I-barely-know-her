# Say who's in for them (5.10): design

Drawn 22 December 2026, waiting for Toby's yes. How far it's got is in `docs/handoff/CURRENT.md`.
`kit.css` and `kit.js` draw the host's sheet from whatever names and answers they're given.
They're a reference for the look, not something to ship.

## What happens

1. Hosts get a line on each weekend card in Next nights: "Add answers", with how many people
   are still to answer. A night's own sheet gets one too: "Someone told you? Add their answer".
2. It opens "Who's said what" for that weekend. Everyone's listed, "No answer yet" first, with a
   tile per night and how many are in at the top. Never-played names stay behind "more", as on
   Invites. The host is in the list as "You".
3. Tap a name and it opens in place: In, Maybe or Out for each night, plus "In for all 3" and
   "Can't do any". Each tap saves at once, with Undo. Opening the next person closes the last,
   and nobody changes group until then, so the list never jumps under a finger.
4. In a night's sheet, everyone sees "told Toby" beside a name the host answered for. It names
   whichever host did it, and that host sees "Told you" in the list.
5. The player sees "Toby added this for you" under their own buttons. No alert is sent.
6. Someone who isn't on the app can be answered for too. Their row has "Send invite".

## Rules for building it

- **Database (ask Toby before applying it):** `rsvps.added_by`, empty unless a host added the
  answer, pointing at the host's login and emptied if that login's deleted. A trigger blanks it
  whenever someone saves their own vote, so it can't be faked or left behind.
- `/api/rsvp/quick` (the buttons on an alert) saves as the server, so the trigger won't fire
  there. That route has to blank `added_by` itself.
- Hosts save through a new route that checks `isAdminDb` on the server, with an audit line.
  Refuse nights that have passed. The person's name is checked like any other.
- **Tapping the same answer must keep it.** Tapping your own answer takes it away today
  (`planVoteChange`). If a host added it, the tap makes it the player's own instead.
- A host can change a vote someone made themselves, once told they're that person's
  own votes, but can't clear it. Votes a host added can be cleared.
- **Players without a login** get one made quietly, the way invites do (`signInEmail` in
  `src/lib/invites.ts`), because votes belong to a login. Nobody's in it until they use their
  link, and `last_sign_in_at` being empty still gives them the welcome. Then:
  - Invites must list a login nobody's used under "Not on the app yet". It goes by
    `user_directory` today, so they'd move to "Already on the app".
  - Undo on their first answer should leave the login: it does no harm.
- **Fix with it:** Admin's Tonight card only lists, and only passes to "Start game with these
  players", people who are in and have alerts on (`loadTonight` in
  `src/components/admin/AdminHomeCards.tsx`). Most people a host answers for won't have alerts.
- Works without changes, because they go by the vote's owner: the counts, the 08:00 lock-in,
  Game on and Poker tonight, the poster, the calendar feed, the create-game ticks, the pop-up
  (it only asks about nights with no answer) and the welcome (it starts with the nights picked).
- The drop-out alert (5.13) should ignore a change a host made: they already know.

## Checked in the drawings

412, and 320 wide with three nights: nothing cut off, nothing under 12px, buttons at least 44px.
Not drawn: four nights in one weekend, which happens at Easter. At 320 that needs checking.
