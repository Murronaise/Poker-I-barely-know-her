# Groups, step 6: start, join, switch, leave, close

Toby's "Build them", 24 December 2026, to "Shall I build these screens, on the test side only?". Test database only, nothing pushed.
Designs: `../ui-pictures/joining-groups/` beside the repo (`art/final/` has the pictures). Database: `20270104_groups_screens.sql`.

## Decisions made while building
- **`groups.join_code`** is separate from `link_code` (the address `/g/<code>`): 8 random characters from `23456789ABCDEFGHJKMNPQRSTVWXYZ`, shown as `K7QM 4XRT`. Never
  start it with the group's name: that leaves few enough to guess. Hosts can make a new one, which stops the old. Toby's group has one too, but it isn't shown until he wants it.
- **`users.outside`**: a login made to join another group. The trigger that puts new logins in group one skips it, and names only have to be unique among
  the others. It comes from the sign-up's metadata (`outside: true`); lying about it only gets you less. The rules on `players` must go by `is_me_in()`,
  not `users.player_name`, or an outside "Dana" who later joins could change another Dana's card.
- **`join_requests`**: made when the name picked has nights or money behind it. Host or co-host says yes or no. New names go straight in.
- **Before joining**, the page shows the group's name, look, nights, host and first names, and whether a name has played. Never money or results.
- **Leaving** empties `user_id` and sets `left_at`; the name and nights stay. The host must hand over first, and so must whoever holds the money.
- **Handing over** (`groups.next_host`, `next_host_gets_money`) happens when the other person says yes. If the money stays, `settings.banker` is set to the old host in
  the same step; if it moves, it goes through `save_group_settings()` so old nights keep their name.
- **Closing**: `groups.closes_at`, a week on, undone by clearing it. A timed job removes the photos, then calls `remove_closed_group()`. Group one can't be closed or left by its host.
- **Starting** needs a code made by the app's owner (`start_codes`, used once) or being the owner.
- **Look**: `groups.colour` (green blue red purple grey), `groups.emblem` (spade heart diamond club crown horseshoe).
- All the database functions are for `service_role` only and are given the user id the server has checked.

## Screens
`/start` (name and look, how you play, who plays, ready) · `/join` (type a code) · `/join/<code>` (doors, which one's you, login, waiting) · switcher in `NavBar` when you're in two or
more · `/groups` (no group yet) · `/g/<code>/admin/people` · hand over · leave (from the switcher and Account) · close (from Group settings) · `/admin/starters` for the owner.
