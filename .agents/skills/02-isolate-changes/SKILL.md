---
name: 02-isolate-changes
description: Put one concern on its own issue branch off develop, unstaged for review. Split mixed edits into named stashes first.
---

# 02 Isolate Changes

Leave one concern, unstaged, on its own issue branch.

## 1. Check what changed

1. Run `node scripts/reports/file-changes-report.ts` to list the changed files,
   branch and stashes.
2. Group the changes into as few concerns as possible. Keep a behavior with its
   tests, migration and contract.

## 2. Split mixed edits

Skip this when there is only one concern.

1. Stash everything first, untracked files included, as a named recovery stash.
2. Save each concern to its own named stash by file or hunk.
3. Check that together they hold every change once. Keep the recovery stash
   until [05-complete-changes](../05-complete-changes/SKILL.md) confirms it is
   no longer needed, and never drop a stash you didn't create.

## 3. Prepare the branch

1. Create or reuse a GitHub issue with the problem and scope.
2. Create `<issue-number>-<short-description>` from an up-to-date `develop`.
3. Restore a stashed concern with `apply`, not `pop`.
4. Leave the changes **unstaged** and report the issue, branch and any stashes.
   Stop here.
