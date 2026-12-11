# Where things stand

**When / who:** 11 Dec 2026, about 17:00, written by Claude Opus 5.5 on Toby's first
account at 88% of its 5-hour limit.

## Live state

- **Live version:** v2.10.2 (commit 2864691), pushed and deployed, with checks green.
- **Database:** the security fix (`security_lock_user_directory_writes.sql`) is
  applied to production.
- **Supabase auth:** passwords need 8+ characters with letters and digits. Leaked-
  password protection is Pro-only and stays off.

## In progress

Nothing is half-built. All helper worktrees from this session were merged and
removed. The only uncommitted work was the handover kit itself (HANDOFF.md, the
/handoff and /pickup commands, scripts/handoff-snapshot.ps1, CLAUDE.md and the
.gitignore update), which is committed to `main` along with this note.

## Waiting on Toby

- Pushing the handover-kit commit to GitHub. Not urgent: the other account uses the
  same folder.

## Next steps (from docs/site-review-2026-12.md, not yet requested)

1. 4.2 Weekly automatic backup
2. 4.3 Error alerts
3. 4.4 Keep test runs off the live database
4. 5.3 Head-to-head on profiles
5. 5.4 RSVP from the notification
6. 5.5 Host "tonight" mode
7. 3.3 Split the biggest screens

Toby picks what's next. Ask him.

## Watch out

- **Unverified, because each needs Toby's login or phone:** WhatsApp sharing on a
  phone (polls and results posters), the Remind unpaid and vote-reminder buttons,
  the highlighted "I've paid" row, and auto-confirm's first real send (the first
  morning a date reaches 4 yes votes).
- **Poster cold render is about 4.5–6.5s on Vercel.** It's cached after that. Every
  share uses a fresh `?v=`, so shares always pay the cold cost.
- **The DB collation is ICU en_US.** Don't use `gte/lt` string ranges on refs; use
  `like 'prefix:%'`.

## Leftover worktrees/branches

Many old `../wt-*` folders and `.claude/worktrees/*` from earlier work are still on
disk. They're all merged long ago, so they're safe to clean up when convenient. Ask
Toby before deleting anything.
