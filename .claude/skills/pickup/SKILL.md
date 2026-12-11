---
name: pickup
description: Start working on poker-tracker in a fresh account or session by loading the handover notes. Use when Toby types /pickup or says he's switched accounts.
---

# Pick up

1. Read `docs/HANDOFF.md` in full. It holds the rules, the workflow and the security
   model, and it overrides habits from other projects.
2. Read `docs/handoff/CURRENT.md`, and `docs/handoff/SNAPSHOT.md` if it's newer
   (compare their dates). If only the snapshot exists, work out the state from it:
   `WIP:` commits, uncommitted files, unmerged branches.
3. Check reality matches the notes:
   - `git status`, `git worktree list`, and `git log --oneline -5 main`
   - whether `main` is pushed: `git status -sb` shows ahead/behind
   - that the live site is up (curl the home page)
   - the plan usage, so you know your budget.
4. Tell Toby in a few plain lines:
   - where things stand
   - what you'll do next
   - anything waiting on him, as a single closing question if a decision is needed.
5. Then carry on from **Next steps**, following the rules in `docs/HANDOFF.md`. That
   includes mixing models, adding a changelog entry with every release, and asking
   before each push or database change.
