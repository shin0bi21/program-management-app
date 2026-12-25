---
name: 02-isolate-changes
description: Map changed files into standalone concerns, isolate multi-concern edits into named stashes when needed, create or reuse the GitHub issue and branch off develop, and leave one concern unstaged for review.
---

# 02 Isolate Changes

Prepare one isolated, reviewable concern on its own issue branch off `develop`
so [03-review-changes](../03-review-changes/SKILL.md) always reviews a single
clean diff.

## 1. Inventory and classify

1. Run `node scripts/reports/file-changes-report.ts --json`. Record branch, base,
   fingerprint, tracked/untracked paths, and existing stashes. Check
   `git worktree list --porcelain` when drafts exist outside the main checkout.
2. Read enough diff, owner guides, callers, and tests to establish coupling;
   leave deep correctness and pattern review to `03-review-changes`.
3. Assign each changed file or hunk to the fewest standalone concerns (keeping
   behavior, tests, migrations, and contract docs together). Flag shared-file
   hunks, dependencies, generated files, and unrelated work explicitly.
4. Record the safest shipping order, acceptance scope, authoritative tests,
   reusable evidence, and any existing issue/branch identifiers.

## 2. Isolate stashes (multi-concern or requested splits only)

Skip stash creation for a clean input or a single concern that is already
alone on its branch. When isolating multiple concerns:

1. Save a named recovery stash covering the complete dirty input (including
   intended untracked files) before modifying the index or working tree.
2. Isolate each concern by exact paths or patch hunks into a named stash.
   Record its immutable object ID, base, path/hunk inventory, and dependencies.
   Use `apply` rather than `pop` so sources stay intact.
3. Verify saved diffs cover every assigned hunk with no missing or duplicated
   changes. Keep the recovery source until `05-complete-changes` verifies
   redundancy. Do not drop existing stashes or remove worktrees.

## 3. Prepare the issue and branch

1. Create or reuse a GitHub Issue with scope and acceptance criteria.
2. From synchronized `develop`, create (or reuse) `<issue-number>-<short-description>`.
3. If the concern came from a stash, `apply` (not `pop`) that stash onto the
   branch and verify restored paths/hunks. Leave changes **unstaged**. If the
   base drifted, reconcile only this concern's delta.

## 4. Hand off

Return the isolated branch, issue number, concern map, dependencies, test
plan/evidence, stash IDs (if created), retained edits, and current
fingerprint. Stop here for `03-review-changes` — do not commit or ship without
explicit user approval.
