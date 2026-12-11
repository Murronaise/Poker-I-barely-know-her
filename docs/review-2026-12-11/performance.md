# Performance and running-cost review

Summary: 3.1 (server-loaded pages) is confirmed done for home, leaderboards, stats and profiles. The one shared cache (`unstable_cache` + tag, 5 min backstop) is well built, and the database itself is healthy (tiny tables, every foreign key indexed, only "unused index" notices). The remaining speed costs are in the browser: the full animation library and the chart library are in the first download of almost every page, and each page load fires several duplicate "who am I" queries.
The share poster is slow because every share bypasses the cache (`?v=Date.now()`) and the cold render downloads fonts and 1-2 MB avatars over the network each time.
No cost danger on free tiers at this size (2 daily/weekly crons, ~1.6k visit rows = 1.2 MB, one realtime table). Findings below are ordered by severity.

## What I verified (no action needed)
- Server-rendered from the shared cache: `/` (revalidate 300), `/stats`, `/profile/[player]`, `/leaderboards` (reads `searchParams`, so it renders per request but still from the cache, zero DB calls on a warm cache). `src/lib/shared-data.ts` uses the anon key with no cookies, so the cache is genuinely shared. Writes call `refreshSharedData()` / `revalidateTag(..., {expire:0})` (claims, payouts routes confirmed).
- Fonts for the site use `next/font/google` (self-hosted by Next, no render-blocking request). Good.
- Avatars in the UI go through `next/image` with a 31-day `minimumCacheTTL`. Good.
- Service worker: network-first navigations with navigation preload, no stale-page caching, `/_next/static` is fetched from network with the browser HTTP cache. Safe and not slowing anything; see PERF-8 for a small optional gain.
- Realtime: only `live_games` is published; channels are removed on unmount; polling only when the tab is visible. The 2 s TV poll is the only aggressive timer (PERF-7).
- Database: `get_advisors(performance)` returns only 22 INFO "unused index" notices (all on tiny tables; harmless). My catalog query found zero foreign keys without a covering index. Biggest table is `site_visits` at 1.2 MB. Seq scans on `game_players`/`rsvps`/`poll_options` are expected: they are 50-230 rows, where Postgres prefers a seq scan anyway.
- Crons: `poll-housekeeping` daily, `settlement-reminders` weekly. Trivial. (Bonus: the daily hit also keeps the free Supabase project from auto-pausing after 7 idle days.)

---

### PERF-1 Share-poster cache is defeated on every use, so every share pays the cold render
- Severity: high
- Size: S
- Confidence: confirmed
- Where: `src/components/ShareGamePosterButton.tsx:42` (`?v=${Date.now()}`); route caching in `src/app/api/share/game-poster/[id]/route.tsx:29`; same pattern `src/app/games/poll/PollsCalendarClient.tsx:379` (`?v=${startedAt}`)
- Problem: The route sends `s-maxage=86400` so Vercel's CDN could serve a finished poster instantly, but the button asks for a brand-new URL every time (`Date.now()`), so the CDN never has it and the 4.5-6.5 s render runs on each page open by the admin, again after the 10-minute "too old" rule, and again after each edit. The button already pre-generates when the page opens, which hides some of this, but it burns a serverless render (Hobby plan has a monthly compute budget) and, on a slow connection, still leaves Toby waiting at the tap ("tap again" toast).
- Fix: Make the version part of the URL stable for the same content: use `?v=<hash of posterFingerprint>` (the fingerprint already exists in `GameHistoryDetails.tsx:112`; any short hash of it works). Same game state = same URL = CDN hit after the first generation; an edit changes the URL, so nothing stale is ever served. Then the 10-minute `POSTER_MAX_AGE_MS` re-make can be dropped. Optional extra: when a game is finalised/settled, fire one background GET of its poster URL (`after()` in the finalise route) so it is already warm before Toby opens the page. For the poll poster use the poll's last-change timestamp or vote-count hash instead of `startedAt`.

### PERF-2 Cold poster render does three avoidable network trips (fonts, avatar resize that probably is not available on the free plan, full-size avatars)
- Severity: medium
- Size: M
- Confidence: fonts confirmed; image-transform availability likely (Supabase image transformation is a paid-plan feature, I could not check the plan without a non-allowed call)
- Where: `src/lib/google-fonts.ts` + `src/lib/poll-poster-ui.tsx:37-48` (5 font files: Geist 600/800/900, Geist Mono 500/700); `src/lib/og.tsx:108-122` (`loadAvatar`); upload code `src/app/profile/[player]/ProfileClient.tsx:260`, `src/app/players/new/page.tsx:60`
- Problem: Each cold serverless instance fetches a Google Fonts CSS file, then 5 TTF files (2 sequential round trips) before drawing anything. The font cache lives only in that instance's memory. Then each winner's avatar first asks Supabase for a resized copy at `/storage/v1/render/image/...`; if that is not enabled for the project this fails and the code falls back to downloading the original (1-2 MB PNG, up to the 1.5 MB cap, otherwise the avatar silently becomes initials) and base64-encoding it. That is up to 2 requests and up to ~1.5 MB per winner, on the critical path. The same originals are what the website's `next/image` optimiser has to chew through (Vercel Hobby allows only 1,000 source images a month; the 31-day cache keeps you well below that today).
- Fix: (a) Commit the Geist TTFs into the repo (e.g. `src/assets/fonts/`) and read them from disk in `loadPosterFonts`/`loadOgFonts`; removes 6 network calls and a point of failure. (b) Resize avatars in the browser before upload (canvas to 256x256 JPEG/WebP, ~15-30 KB) at the two upload sites; this makes posters, `next/image` and page loads all lighter, and then `loadAvatar` can drop the `/render/image/` attempt (or keep it as a fallback). Existing big avatars can be left; only new uploads shrink. Expected cold render: from ~4.5-6.5 s to roughly 1.5-2.5 s (estimate), and PERF-1 means most shares never pay it.

### PERF-3 The whole animation library is downloaded on every page
- Severity: medium
- Size: M
- Confidence: likely (can't run a bundle analyser; reading the imports)
- Where: root layout `src/app/layout.tsx` mounts `MotionProvider`, `NavBar`, `BottomTabBar`, `PullToRefresh`, `SignInNudge`, `InstallPrompt`, `PollLoginPrompt`, all of which `import { motion } from "framer-motion"`; ~45 files in total use it.
- Problem: Because the layout itself uses the full `motion` component, the complete Framer Motion bundle (roughly 30-35 KB gzipped) is in the first-load JS of every route, including `/login`, `/offline` and the tiny pages. On mobile data that is a few tenths of a second on every cold visit.
- Fix: Use Framer's `LazyMotion` with `domAnimation` loaded asynchronously (`features={() => import("./motion-features").then(m => m.default)}`) in `MotionProvider.tsx`, and switch `motion.div` to `m.div` (`import * as m from "framer-motion/m"`), starting with the 7 layout-level components. A mechanical find-and-replace over the rest. The initial cost drops to ~5 KB, the animation code arrives after first paint. Items using `animate`/`useMotionValue` (PullToRefresh) work with `LazyMotion` too. Estimated saving ~20-25 KB gzipped per page.

### PERF-4 Recharts (the chart library) is in the first load of the home page
- Severity: medium
- Size: S
- Confidence: confirmed (imports); size likely (Recharts 3 plus its d3 dependencies is typically ~90-110 KB gzipped)
- Where: `src/components/home/LifetimeProfitPanel.tsx:7` -> `src/components/LifetimeProfitChart.tsx:17`; also static in `src/app/leaderboards/page.tsx:4`, `src/app/stats/StatsClient.tsx:26`, `src/app/profile/[player]/ProfileClient.tsx:39`, `src/components/RivalryChart.tsx:17`. There is no `next/dynamic` or `import()` anywhere in `src/`.
- Problem: The home page, the most-visited one, ships the chart library even though the chart is below the stats cards on a phone. This is the largest single piece of the "~450 KB" the previous review measured, and the server-rendering work in 3.1 did not change it.
- Fix: Wrap the chart components in `next/dynamic(() => import(...), { ssr: false, loading: () => <Skeleton .../> })`. `LifetimeProfitPanel` already has a skeleton to reuse. Do it for `LifetimeProfitChart` (home, leaderboards), `RivalryChart` (rivals) and the chart section of `StatsClient`/`ProfileClient` (split out the chart blocks). Alternatively hand-draw the lifetime-profit bars as inline SVG on the server (it is a plain horizontal/vertical bar chart), which would also make it appear in the first HTML. Estimated saving ~90 KB gzipped on home, i.e. ~0.5 s on slow 4G.

### PERF-5 Signed-in page loads fire 5-6 duplicate `users` lookups plus two duplicate live-game watchers
- Severity: medium
- Size: M
- Confidence: confirmed
- Where: `src/components/NavBar.tsx:~85-100` (users + `players` avatar), `src/lib/use-is-admin.ts:27` (users by email), `src/components/home/use-my-player-name.ts:20` (users by email), `src/components/AdminLedgerSummary.tsx:63` (users by email, then `loadAllSettlements` + games again for admins even though the server already passed `games` and the cache already holds `settlements`), `src/components/home/use-next-game.ts:44-56` (polls, then options, rsvps; `PollLoginPrompt`/`PollBanner` repeat the same three queries), `useResumableLiveGameId` mounted twice (BottomTabBar and HomeHero) and `useWatchableLiveGameId` (realtime channel plus 3-minute timer) in HomeHero.
- Problem: On the home page a signed-in player's phone makes roughly 8-10 Supabase requests after load, several asking the identical question ("what is my users row?"), sequentially after the auth check, so the personal bits (hero, my stats, admin banner) pop in late. With ~12 users this costs nothing in money; it costs seconds on mobile data.
- Fix: One shared small client store (a React context mounted in the layout, or a module-level promise) that loads the signed-in user's `users` row (`player_name`, `is_admin`) once, and have NavBar, `useIsAdmin`, `useMyPlayerName` and AdminLedgerSummary read from it. Better still, since the middleware already verifies the session on the server, have the root layout (server component) read the user + row once and pass it down as a prop/context, so no client queries are needed at all. Pass the server's `settlements` (already in `getSharedData()`) into `AdminLedgerSummary`. Share one `useResumableLiveGameId`/watch instance via the same context.

### PERF-6 History-detail page makes ~9 sequential database calls and a network auth check
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `src/app/games/history/[id]/page.tsx:46-85`
- Problem: `fetchSavedGame` -> `auth.getUser()` (a network call to Supabase Auth, whereas `getClaims()` is local) -> `isAdminDb` -> settlements -> claims + viewer keys -> payment handles -> admin note -> players avatars -> `fetchEffectiveGames` (every game, just to compute "achievements unlocked"). Each waits for the previous one. This is the page everyone opens from the WhatsApp link, so it is the one most often hit on mobile data. It is also fully dynamic (reads cookies), so it cannot be cached. If Vercel's function region differs from Supabase's (see PERF-9), each hop is ~80+ ms, so this page could take 1-2 s of server time.
- Fix: Replace `getUser()` with the cheaper claims check used elsewhere; run the independent queries in one `Promise.all` (settlements, avatars, admin note, handles, all-games); take the games list and avatar map from `getSharedData()` (already cached, zero DB calls) instead of `fetchEffectiveGames(sb)` plus a separate `players` query. Estimated: from ~9 round trips to ~3.

### PERF-7 TV screen polls a serverless function every 2 seconds, uncached
- Severity: low
- Size: S
- Confidence: confirmed
- Where: `src/lib/use-tv-feed.ts:POLL_MS = 2000`, `src/app/api/tv/[id]/route.ts` (`no-store`, service-role read each time)
- Problem: One TV open for a 5-hour game is ~9,000 function invocations and database reads; it also keeps polling when nobody is watching (e.g. TV left on after the game ends, "ended" status keeps polling too). Fine for one TV; with two TVs plus a forgotten tab it adds up against Hobby function limits. Normal signed-in spectators use the realtime channel instead, so this is only the keyed TV link.
- Fix: Cheap wins: stop polling (or back off to 30 s) once the status is `ended`/`missing`; add `Cache-Control: public, s-maxage=1, stale-while-revalidate=2` so several TVs share one database read per second; raise the interval to 3-4 s (the clock is client-side anyway).

### PERF-8 Service worker only helps offline; repeat visits re-download every file unless the browser cache keeps them
- Severity: nice-to-have
- Size: S
- Confidence: likely
- Where: `public/sw.js` (`/_next/static/` handler)
- Problem: Next's hashed build files are served with `immutable` headers, so the browser cache already handles repeat visits and this is mostly fine. The installed-app experience on a flaky connection, though, is: every launch needs the network for the HTML. Not a bug, an explicit choice documented in the file header (avoiding stale pre-game screens).
- Fix (optional): stale-while-revalidate for `/_next/static/*` from the SW cache (safe because names are content-hashed) so an installed app opens its JS/CSS instantly even on a weak signal; keep HTML network-first.

### PERF-9 Check the Vercel function region matches the Supabase region
- Severity: low
- Size: S
- Confidence: speculative (could not read the Supabase region with the allowed tools)
- Where: `vercel.json` (no `regions` set; Vercel defaults to Washington DC, `iad1`)
- Problem: The group is UK-based. If the Supabase project is in London/Ireland and Vercel functions run in the US, every server-side query (home cache refill, history page, share images, crons) crosses the Atlantic (~80-100 ms each). It multiplies PERF-2 and PERF-6.
- Fix: In Supabase dashboard note the project's region; in Vercel project settings -> Functions, set the region to the nearest (`lhr1` London or `dub1` Dublin). One setting, no code change.

### PERF-10 Over-fetching with `select("*")` on poll tables, and a wide admin-visits fetch
- Severity: nice-to-have
- Size: S
- Confidence: confirmed
- Where: `PollLoginPrompt.tsx:39-52`, `PollBanner.tsx:42-56`, `use-next-game.ts:47-56`, `MeDashboard.tsx:63-64`, `AdminHomeCards.tsx:212-222`, `PollsCalendarClient.tsx:112-129,305`, `games/poll/[id]/page.tsx:44-46`, `admin/visits/page.tsx:63`
- Problem: All poll/options/RSVP reads pull every column. The tables are small (227 options, ~120 RSVPs), so this is a few KB per page, not a real cost today. `rsvps` is re-read in full on each poll refresh (`PollsCalendarClient.tsx:305`).
- Fix: Only list the columns used (`id, game_date, start_time, label` etc.). Low priority; fold in when PERF-5 consolidates the poll reads.

### PERF-11 Games list, players, rivals and recap pages still load in the browser or per-request without the shared cache
- Severity: nice-to-have
- Size: M
- Confidence: confirmed
- Where: `src/app/games/page.tsx` and `src/app/players/page.tsx` (both `"use client"`, fetch games, deleted ids, avatars and registered players themselves after load); `src/app/rivals/page.tsx` and `src/app/recap/[year]/page.tsx` (server, but `force-dynamic` and read via the cookie client: no cache); `src/app/games/history/[id]/page.tsx` (PERF-6).
- Problem: These are the remaining pages 3.1 did not move. `/games` and `/players` still show a skeleton, then download ~450 KB-class JS, then run about 4 queries. `/rivals` and `/recap` are pure public data computed from games, so each visit refetches every game from the database for nothing. The home page now warms the browser's `game-store` cache, which hides the problem on in-app navigation but not on a direct link or first open.
- Fix: Same recipe as home: server page calls `getSharedData()` and passes `initialGames`/`avatarMap` as props; for `/rivals` and `/recap/[year]` swap `createSupabaseServerClient + fetchEffectiveGames` for `getSharedData()` (then they no longer need cookies and can use `revalidate = 300`; the recap needs only `games`). Leave anything personal (my games, admin buttons) in small client islands.

### PERF-12 Visit tracker fires a function + database write on nearly every navigation
- Severity: nice-to-have
- Size: S
- Confidence: confirmed
- Where: `src/components/VisitTracker.tsx`, `src/app/api/track-visit/route.ts`; `site_visits` has 4 indexes, all currently "unused" per the advisor
- Problem: Each new path per minute is one POST (serverless invocation + insert). At 12 friends it is trivially cheap (1,539 rows ever = 1.2 MB). Worth knowing only because it is the single biggest source of function invocations after the TV feed, and the table has no retention.
- Fix: Optional: delete rows older than ~6 months in the existing weekly cron; drop the three unused `site_visits` indexes (`idx_site_visits_visitor`, `site_visits_user_id_idx`, `site_visits_device_id_idx`) only if the admin page does not filter on them (it reads `order by visited_at limit N`).

---

## Suggested order for Toby
1. PERF-1 (one-line-ish change, biggest feel difference for sharing).
2. PERF-4 + PERF-3 (together take ~110-120 KB gzipped off first load; PERF-4 is the easy half).
3. PERF-9 (one dashboard setting; do it first if the regions are mismatched).
4. PERF-2, PERF-5, PERF-6, then PERF-11 when moving the next pages to the server.

## Facts for memory (learned from this review, not from memory store)
- Supabase project region is unknown to me; Vercel region is default (no `regions` in `vercel.json`).
