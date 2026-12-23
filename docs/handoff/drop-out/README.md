# Drop-out alert (5.13): design

Drawn, approved and built on 22 December 2026 (2.12.200), with both extras: the WhatsApp button and
the "gap filled" alert. Whether it's live is in `docs/handoff/CURRENT.md`.

## What happens

1. Someone pulls out of a locked-in night. The pop-up says "Toby will be told", with Undo.
2. A minute or two later the hosts are told who, how many are left and who's been asked. Everyone
   who said maybe is asked if they can make it, and can answer from the alert.
3. Tapping the host's alert opens that night on Polls. If it's short, an amber box that only hosts
   see says how many more are needed, who pulled out and when, and who's been asked. Its button
   writes a message to the WhatsApp group.
4. Everyone sees "Friday's locked in, needs 1 more" in amber in Next nights.
5. The hosts hear when someone coming in brings it back to enough.

The night stays locked in. Only a host can call it off.

## Rules

- **Counts as pulling out:** someone's own change from in to out, maybe or no answer, before the
  night starts. Also if a host had answered for them, and if they delete their account.
- **Doesn't count:** anything put right before the check; anything a host changes for them; people
  who weren't in; nights that aren't locked in, have been called off or have started.
- It goes by what they're saying when it's checked, not by the note of what they did.
- **The only host pulling out:** nothing's sent, as the app can't know if the night's still on. With
  more than one host, the others are told.
- **Hosts** are told day or night, and there's no switch for it. A later alert about the same night
  takes the last one's place on their phone.
- **Maybes** are asked even if there are still enough. Not hosts, not whoever's just pulled out, and
  nobody twice in a day about the same night. Between 10pm and 8am they're left until morning. On
  the day, "Poker tonight" asks them, so they're only asked again if someone goes after that.
- Maybes without alerts can't be asked, so the hosts' alert names them.
- The maybes' alert goes by the "Game confirmed" switch, and never says who dropped out.

## Wording

It's all in `src/lib/drop-out-words.ts`, and its tests show every case. "Friday" is the weekday
when it's within six days, then "tomorrow" and "tonight", or "Fri 29 Jan" further off.

| To | When | |
|---|---|---|
| Hosts | Short | **Ben's pulled out of Friday** / 3 left and you need 4. Liam and Jake said maybe, and they've been asked. |
| | Still enough | … / 5 still in, so it's on. Liam and Jake said maybe, and they've been asked. |
| | Nobody to ask | … / 3 left and you need 4. Nobody said maybe. Tap to ask the group. |
| | No alerts on | … Liam's been asked. Jake said maybe too, but hasn't got alerts on. |
| | In to maybe | **Ben's now a maybe for Friday** |
| | Answer taken away | **Ben's no longer in for Friday** |
| | Two together | **Ben and Kai have pulled out of Friday** |
| | Another, later | **Kai's pulled out of Friday too** / … Liam and Jake have already been asked. |
| | After 10pm | … Liam and Jake said maybe. They'll be asked in the morning. |
| | On the day | **Ben's pulled out of tonight** / 3 left and you need 4. It starts at 7:30pm. |
| | That morning, before "Poker tonight" | … Liam and Jake said maybe. They'll be asked soon. |
| | Gap filled | **Liam's in for Friday** / You're back to 4, so it's on. |
| Maybes | Short | **Can you make poker on Friday?** / You said maybe, and we're now one short. Fri 29 Jan at 7:30pm, 3 in so far. |
| | Still enough | … / You said maybe, and someone's dropped out. … |
| The group | WhatsApp | 🃏 We're one short for poker on Friday (29 Jan, 7:30pm). Can anyone make it? 👉 (the night's link) |

## How it works

- Votes go straight from people's phones to the database, so it's the database that notices. A
  trigger writes anyone going in or out of a locked-in night into `night_changes`. The site notes the
  votes it saves itself (`src/lib/night-changes.ts`): the buttons on an alert, a host changing their
  own answer in Add answers, and someone deleting their account.
- `due_at` in that table is when to look at a change next. Once a minute, if any are due, the database
  calls `/api/cron/drop-outs`, and `src/lib/drop-outs.ts` decides who's told. If the maybes are
  waiting until morning, that's what `due_at` says.
- The timer proves itself with a random key the database made and keeps in Supabase's Vault. The site
  asks the database if the key's right, so there's nothing to copy into Vercel.
- Each alert's claimed in `push_sends` first, so it only goes once: `drop-out` for the hosts (one per
  change), `drop-out-ask` for the maybes (one per person per night per day).
- If nothing gets through to the hosts it tries again every five minutes for an hour.
- If the timer itself stops, the 08:00 (UTC) job sends whatever's overdue and tells the hosts the
  job failed. It says nothing about a night that's been played.
- The host's box reads `/api/admin/drop-outs` (hosts only), again whenever the night's answers change.

**The database change** is `supabase/migrations/20261222_drop_out_alerts.sql`. It went in on
22 December 2026, before the code. It turned on two Supabase extras, `pg_cron` and `pg_net`. How to
stop the alerts in a hurry, and how to undo all of it, is at the bottom of the file.

## Decided while building

- "Toby will be told" is also on the page an iPhone opens from an alert, and in the reply when
  someone taps "I'm out" on an Android one. It isn't said once the night's started, or in the box
  that asks for votes at log-in, where all you can take back is a yes you've just given.
- People who pull out within a minute or so of each other go in one alert.
- The box doesn't list someone who tapped yes by mistake and took it back within a minute. It does
  list everyone else who's gone, even if the host's phone couldn't be reached.
- If the box can't be read, it still says who said maybe and has the WhatsApp button.
- The amber line and the box stay until midnight on the night.
