---
name: 05-complete-changes
description: After a merge, close the issue, sync develop, and remove the concern's branch and leftover stashes.
---

# 05 Complete Changes

Clean up after a concern merges to `develop`.

1. Confirm the PR merged and the issue's scope is done. Tick its boxes and close
   it. Keep it open if work remains.
2. Switch to `develop`, fast-forward it, and confirm it is clean and matches
   `origin/develop`.
3. Check that the concern's branch is gone locally and remotely. Before removing
   a leftover branch or worktree, confirm it holds no unmerged work.
4. Drop only this concern's stashes, after checking that the merge contains
   their changes. Leave every other stash and branch alone.
5. Report what shipped and what is left. Stop here: starting another concern or
   deploying needs its own approval.
