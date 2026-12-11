---
name: handoff
description: Package the current state of poker-tracker work so another Claude account or session can carry on. Use when Toby types /handoff, says he's switching accounts, or plan usage is near the limit.
---

# Handoff

Goal: someone with none of this conversation can open `docs/handoff/CURRENT.md` and
carry on the work. Keep this cheap: usage is probably nearly gone. Write it yourself;
don't spawn helpers.

1. **Stop safely.** Let any running helper agents finish if they're close to done;
   otherwise stop them, and record what they were doing. Don't start new work.
2. **Save the code.**
   - For each worktree with changes (`git worktree list`, then `git -C <path> status --short`),
     commit to its own branch with a message starting `WIP:`. Don't merge WIP into `main`.
   - Push a WIP branch only if Toby has approved pushing in this session. Otherwise
     leave it local; the other account uses the same disk.
   - Never commit `.env*` or other secret files.
3. **Write `docs/handoff/CURRENT.md`**, replacing what's there, with these sections:
   - **When / who:** date and time, and which account/model wrote it.
   - **Live state:** the last version on the live site (top of `src/lib/changelog.ts`)
     and the latest `main` commit, plus whether it was pushed and deployed.
   - **In progress:** each task: what Toby asked for, in his words where possible; what's
     done; what's left; its branch or worktree; and whether it's tested.
   - **Waiting on Toby:** decisions or approvals asked for but not yet answered, such as
     a pending "push it?", a design to approve, or a database change.
   - **Next steps:** an ordered list the next session can just follow.
   - **Watch out:** anything surprising learned this session (gotchas, things that
     looked right but weren't).
   - **Leftover worktrees/branches:** which are done and can be removed.
4. **Update the long-term files** only if something changed that should outlast this
   task: rules in `docs/HANDOFF.md`, ticks in `docs/site-review-2026-12.md`.
5. **Commit the docs to `main`** with `docs: handoff notes`. Don't push unless Toby has
   said to push in this session; ask him, as the closing question.
6. **Tell Toby in 3–5 plain lines:** it's packaged; open this same folder in the other
   account and type `/pickup`; and anything waiting on him.
