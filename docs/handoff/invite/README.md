# Personal invites and the welcome (5.9 and 5.12): design

Drawn 22 December 2026. **Toby said "Build it" the same day.** How far it's got is in
`docs/handoff/CURRENT.md`.
`kit.js` and `kit.css` draw the nine screens (they need the photos, the Geist font files and
some numbers passed in, so they're a reference for the look, not something to ship).

## What happens

1. Admin, then Invites (also a button on a player's page): players not on the app yet, each
   with Send. "Someone new" takes a name. Players already on it can be sent a new link if
   they've changed phone. Toby's own account isn't in that list.
2. Send opens WhatsApp with the message written.
3. The link opens a face-down card: "Jake, you've been dealt in". Nothing is used up yet.
4. "Turn it over" uses the link, signs them in and turns the card: a court card with their
   photo, their initial as the rank. No email, no password.
5. Their story, in the recap story's style: nights played, best night, closest rival.
6. Last slide: tap the nights that suit, then "Count me in".
- Someone with no games gets one slide (Omaha, the usual buy-in, where and when), then the vote.

## Rules for building it

- Only an admin can make a link, checked on the server. A link never signs anyone in as an admin.
- Long random code in the link; only its hash is stored. One use, seven days, and sending
  again cancels the last one. Opening the page must not use it up (WhatsApp opens links to
  draw the preview): only the button's POST does, in one atomic update.
- New table for the links, closed to everyone but the server. **Ask Toby before applying it.**
- The account needs an email address in Supabase, so one is made up (`NO_EMAIL_DOMAIN` in
  `src/lib/invites.ts`). Check everything that reads `user.email` first: the account page, password change, delete
  account, and `isAdminDb`. Let them add a real email later, on the Me tab.
- The welcome shows once per account, not per phone, and the X goes to Home.
- Losing players: "best night" needs kinder wording if they've never finished up. Closest
  rival needs at least two shared nights, or skip that slide.

## Test before promising "this phone will remember you"

- iPhones: Safari limits cookies set by page scripts to about a week without a visit, so the
  login must be set, and kept fresh, by the server.
- Whether an app added to an iPhone's home screen keeps the login made in Safari. If not,
  they'd need a new link opened from inside it, or an email.
