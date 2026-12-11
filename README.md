# Poker Tracker

Poker Tracker is a private web app (a PWA) for a home poker game. It records games and
results, works out who owes whom, keeps the leaderboards and player history, runs the
weekend game poll, and sends push notifications.

- **Live site:** https://poker-i-barely-know-her.vercel.app (deployed by Vercel)
- **Stack:** Next.js 16 (App Router), React 19, Tailwind v4, Framer Motion, Recharts,
  Supabase (Postgres, auth, storage, realtime), Vitest and ESLint.
- **Node.js:** use Node 22 or newer (CI runs Node 22).

## Documentation

Read **[docs/HANDOFF.md](docs/HANDOFF.md)** first. It covers the rules, the privacy and
security model, and how to ship. Also useful:

- [AGENTS.md](AGENTS.md): notes for AI coding sessions
- [AUTH_SETUP.md](AUTH_SETUP.md): accounts, roles and permissions
- [supabase/migrations/](supabase/migrations/): database migrations. The header of each
  file says whether it is applied.

## Environment variables

The code reads these variables (names only). Set them in `.env.local` for local work and
in the Vercel project for the live site:

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, `RSVP_ACTION_SECRET`,
`TV_TOKEN_SECRET`, `REMINDER_AFTER_DAYS`, `REMINDER_MAX_PLAYERS`, `REMINDER_WEBHOOK_URL`,
`EXPO_ACCESS_TOKEN`.

Never commit real values. `.env*` files are git-ignored.

## Running locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Checks

Run these before pushing:

```bash
npx vitest run          # unit tests
npx eslint src          # lint
npx next build --webpack
npx tsc --noEmit -p .   # type check
```
