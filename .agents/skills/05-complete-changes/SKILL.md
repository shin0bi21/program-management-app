---
name: 05-complete-changes
description: Close completed issues, verify merged branch and worktree removal, reconcile recovery stashes, and confirm final repository state after shipping.
---

# 05 Complete Changes

Own post-merge cleanup and final request reconciliation after
[04-ship-changes](../04-ship-changes/SKILL.md) merges to `develop`. Run after
each concern merge in an end-to-end shipping request, or standalone. Do not
start additional shipping or deployment here.

## 1. Verify merge and remove leftovers

1. Verify the PR is merged into `develop` and acceptance criteria are met.
   Explicitly close the completed issue if still open; keep broader issues open
   for unfinished scope.
2. Confirm the concern branch has no unmerged work (including after a squash
   merge). If not already removed by `--delete-branch`, delete it locally and
   remotely after verifying the active branch is not `main`. For linked
   worktrees, verify locally important ignored files are safe, remove the clean
   worktree, and confirm via `git worktree list`.

## 2. Reconcile recovery sources

1. Inspect `git stash list` and `git worktree list --porcelain` once.
2. Remove only request-owned stashes verified as redundant against the merged
   result (merged ancestry or a clean checkout alone is insufficient).
3. Preserve unrelated, mixed, or deferred sources and note their ownership.
   Never clear all stashes or delete unrelated branches/issues.

## 3. Confirm state and report

1. Verify `develop` is clean and equals `origin/develop` (run
   `node scripts/reports/file-changes-report.ts --json` only after cleanup
   mutations or when reconciling retained edits).
2. Report each concern as shipped, retained, excluded, or blocked with its
   issue/PR/commit, verification summary, final branch state, and any remaining
   recovery sources.
3. For multi-concern requests, return control to the caller for the next
   concern. Stop after the report; deployment requires separate authorization.
