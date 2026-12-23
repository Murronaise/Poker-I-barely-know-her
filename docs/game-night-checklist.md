# Game Night Test Checklist

Site: https://poker-i-barely-know-her.vercel.app

This takes about 10 to 15 minutes. It checks last night's new features with real logins and real phones before the next proper game.

**Just want a quick sanity check before tonight, not a full feature audit?**
Open **Admin → Test Games** — there's a fold-out **Pre-game check** there with
just the 6 things that would actually ruin the night if they were broken.
This full 17-step list is for after a deploy, to check *everything* new is
still working.

**Before you start**

- Use a **Test game** wherever you can. Admin → Test Games, or tick **Test game** on Create Game. Test games never touch real stats, history or money.
- Tick the box as you go. If a step doesn't match the "Expected" line, stop and follow **If something fails** at the bottom.

---

## Host on laptop or phone

1. [ ] **Admin page loads.** Go to `/admin` (signed in as the host).
   Expected: You see the **Money owed** card, **Payments to confirm**, the **Poll** card (next poll), the **Game** card with **Start New Game**, and the tool links **Pay Winners**, **Site Activity**, **Merge Names**, **Restore Games** and **Test Games**. Open **Site Activity**: it shows **Signed-in people** and **Not signed in · N devices**.

2. [ ] **Create a test game.** Open **Start New Game**. Tick **Test game**. Tap **Same as last time**.
   Expected: Players, blinds, timer, buy-in and venue fill in from last time. If a game is confirmed for today, players who said yes on the RSVP are already ticked. Scroll to **Blind schedule**: the choices are **Off**, **Auto-double** and **Custom**, and picking one shows a **Preview**.

3. [ ] **Set a 1-minute auto schedule.** Still on Create Game, choose **Auto-double** and set each level to 1 minute. Start the game and open the live table.
   Expected: Levels move up by themselves. A **Break** shows when a break is due. About one minute before a level ends you hear a bell. In the last 5 seconds you hear a tick each second.

4. [ ] **Sound settings.** Tap the speaker button (**Sound**) on the live table. Try mute, change the volume and press **Test**. Close it, then reload the page.
   Expected: Mute and volume work and the test sound plays. After reloading, your settings are still there. (Settings are remembered per device, so your phone and laptop may differ.)

5. [ ] **Phone bottom bar.** On your phone, open the live test table. Use the bottom bar: **Start** / **Pause**, the clock, **Add player**, and **More**.
   Expected: Buttons are big and easy to tap. **Start** and **Pause** change the clock. **More** opens seats, chips, TV and sound.

6. [ ] **Rebuy and bust with Undo.** Tap **Rebuy** on a test player, then tap the skull (bust) button on another.
   Expected: An **Undo** pop-up appears after each one. Tapping **Undo** reverses it.

7. [ ] **Fix a mistake from the Events log.** Open the **Events** log. Tap the rebuy you just made.
   Expected: For the rebuy you get **Change amount** and **Remove**; for the bust you get **Un-bust**. Each change shows in the log as a correction, not as a silent edit.

8. [ ] **Seat draw and chip counter sounds.** Open the seat draw, then the chip counter. Count some chips until the total balances.
   Expected: The seat draw plays a sound. The chip counter chimes when the numbers balance.

9. [ ] **End the test game.** Finish the test game and go to the results screen.
   Expected: The results screen shows. **Unlocked tonight** lists any achievements earned. The leaderboard shake-up appears. There is **no** **Share results** button, because test games are never shared.

---

## TV

10. [ ] **Connect the TV.** On the live table, open **More** and tap **Show on TV**. Open the address it gives in the TV's web browser, then tap the TV's five cards on your phone. Forget the TV and connect it again by pointing your phone's camera at the big card.
    Expected: The phone says **It's on the TV** on the fifth tap, with a small picture of the TV, and the TV changes within a couple of seconds. Five wrong cards shake and clear.

11. [ ] **The TV follows along.** A test game never shows on a TV, so it shows the next night. Leave it for 15 minutes, then turn the TV off and on and open the page again. On a real night, bust somebody and let the blinds go up.
    Expected: The TV's screensaver stays away. It's still connected after being off, with no cards to tap. On the night, whoever's out gets their moment, and so do the blinds and the winner.

---

## Player on their phone

Ask a regular player to do these on their own phone, signed in as themselves.

12. [ ] **Me tab.** Tap **Me** in the bottom bar.
    Expected: The dashboard shows your next game with a one-tap **RSVP** (Yes or No). It also shows what you owe or are owed, and your recent form.

13. [ ] **Home page.** Open the home page.
    Expected: If a game is live, the hero shows **Game on now** with **Join** or **Watch**. Otherwise it shows **Next game** with **Details** and **Are you in?**. If there is no game, it says **No game planned**.

14. [ ] **Leaderboards season switcher.** Open **Leaderboards**. Switch between **All time**, **This year** and the quarters.
    Expected: The boards change for each choice. The **Season standings** table shows **Player**, **Nights**, **Wins**, **Best night** and **Net**, with a **Champion** and **Leading** label where they apply.

15. [ ] **Trophy cabinet.** Open your own profile page.
    Expected: The **Trophy cabinet** shows the achievements you have earned, and any new ones have a mark.

16. [ ] **Watch the live game.** Open the live game page at `/games/<id>/watch` (or tap **Watch** on the home hero). Ask the host to record a rebuy, a bust and a level change on the test table.
    Expected: The watch page updates within a few seconds. The player hears a sound for busts, rebuys and level-ups (turn the phone volume up and check the sound is not muted).

17. [ ] **Install on iPhone (if not done yet).** Open `/install` in Safari and follow the steps on screen.
    Expected: After adding it to the home screen, the **Poker Tracker** icon opens the site full screen, without the Safari address bar.

---

## If something fails

Please note these four things:

1. What you tapped (for example "Rebuy on the test table, then Undo").
2. What you expected to happen (copy the **Expected** line).
3. What actually happened.
4. A screenshot of the screen.

Then send all four to Claude in chat. Please don't try to fix anything yourself, and don't use a real game to test.
