---
name: 04-ship-changes
description: Commit, push, open a PR to develop, wait for its checks, and squash-merge one approved concern.
---

# 04 Ship Changes

Ship one concern into `develop` after the user has reviewed the diff and
approved shipping it.

1. Confirm the branch holds only this concern and no serious finding is open.
   Run `git diff --check`.
2. Commit with the issue number, push, and open a PR to `develop` with
   `Closes #<issue-number>`.
3. Wait for the required checks: `gh pr checks <number> --watch`. If one fails,
   read its log, fix the cause and push again. If none start or one stalls,
   report it. Never bypass a check.
4. If the branch is behind, run `gh pr update-branch` and wait for the checks
   again.
5. Merge the commit that passed:
   `gh pr merge <number> --squash --delete-branch --match-head-commit <sha>`.
6. Continue with [05-complete-changes](../05-complete-changes/SKILL.md), unless
   the user asked only for the merge.
