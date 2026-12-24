# Pictures for page tops, plain screens and Home (5.21)

Built on 23 December 2026 as 2.12.215, after Toby saw drafts and said "Build them all". Earlier the same day: "For more UI
elements so long as it doesn't slow the page down to much".

- `make.py` holds every description and asks ComfyUI (`../corner-icons/README.md` says how to start it). `finish.py` crops, fades and
  shrinks the chosen ones into `public/pictures`. The first number in a picture's name in `finish.py` is the try that was picked.
- **Where they show:** `PageTitle` (Players, Game nights, Polls, Stats), `SceneScreen` (offline, page not found, page didn't load),
  `EmptyNote` (empty lists), `ClubDoor` (log in only), `home/SeasonRoom` with the dates in `src/lib/season-room.ts`.
- **Black fades to see-through** by how bright each dot is, so the edges melt into any dark page.
- **Made bigger in 2.12.216**, when Toby said some could be larger, "like the login page for example". The door is a new picture, as wide
  as the screen (`door.txt` has its description). Page tops are half as tall again, empty lists have the picture above the words.
- **Weight:** 13 to 66 KB each. The see-through part was half of it until `alpha_quality` came down to 25.
- **Home's room comes in after the page is running**, because a saved page could be from another month. The words never wait for it.
- **The offline picture is saved on the phone by `public/sw.js`.** Rename it and that list has to change, along with `CACHE_VERSION`.
- **Don't put `isolate` on a page's `<main>`** to layer a picture: pop-ups inside it would then open underneath the menu bar.

Speed on a slowed-down pretend phone, before and after (middle of three): first words the same or sooner everywhere. The biggest thing
on the page arrived sooner on Players (1.5 to 0.9 s), Game nights (1.7 to 1.1) and Polls (1.5 to 0.5), and later on Home (1.9 to
2.4) and log in (1.4 to 1.8), where it's now the picture. Each page loads 12 to 46 KB more.
