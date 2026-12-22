# Festive look: the design (22 December 2026)

To-do item 5.8. **Waiting for Toby's yes. Nothing is built in the app yet.**

- **Fairy lights** under the top bar on every page. The bulbs are the four suits, and three
  groups of them twinkle slowly and separately.
- **Snow** falls for about ten seconds each time the app is opened, not on every page. Some
  flakes have suits on their tips. It settles on each page's main card, on the Leaderboards
  podium and along the bottom bar, and then it stops. It falls in front of the page and under
  both bars: snow moving behind the blurred cards would make phones redraw the blur non-stop.
- **Santa hats** on the logo and on every photo 28px or bigger. The leader's hat is gold and
  takes the crown's place.
- **Home's date tile** is a present: a bow, and a ribbon that fades out behind the date.
- **Live table:** lights, hats, and Christmas jumper card backs for the deal. No snow there.
- **Animations turned off:** no falling snow and steady lights, with the rest already settled.
- **Dates (suggested):** comes on by itself on 1 December and goes after 1 January, UK time.

## For whoever builds it

- `kit.mjs` draws every piece. `hang.js` and the `p-*.js` files only hang them on a page to
  take pictures: don't ship those.
- `PlayerAvatar` clips its own corners, so a hat needs a wrapper round it. When a player is out,
  the hat should dim with the photo.
- Nothing festive should take taps or be read out by a screen reader.
