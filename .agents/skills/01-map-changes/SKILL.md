---
name: 01-map-changes
description: Identify independently reviewable concerns and, when splitting is authorized, isolate multi-concern files or hunks into named stashes before review or shipping.
---

# 01 Map Changes

Classify changes into the fewest standalone concerns. A cohesive diff is one
concern; do not split by directory or manufacture groups that cannot stand alone.

Read-only mapping is permitted whenever review or shipping needs it. Stash
preparation requires authorization to split or ship. Do not create issues,
branches, commits, or remote changes here. Keep all stash mutations in one
serial workflow.

## 1. Inventory and classify

1. Run `node scripts/reports/file-changes-report.ts --json`. Record branch, base,
   fingerprint, tracked/untracked paths, and existing stashes. Check
   `git worktree list --porcelain` when drafts exist outside the main checkout.
2. Read enough diff, owner guides, callers, and tests to establish coupling;
   leave deep correctness and pattern review to `02-review-changes`.
3. Assign each changed file or hunk to exactly one concern (keeping behavior,
   tests, migrations, and contract docs together). Flag shared-file hunks,
   dependencies, generated files, and unrelated work explicitly.
4. Record the safest shipping order, acceptance scope, authoritative tests,
   reusable evidence, and any existing issue/branch identifiers.

## 2. Isolate stashes (multi-concern or requested splits only)

Skip stash creation for a clean input or a single concern that can move
directly onto its branch. When isolating multiple concerns:

1. Save a named recovery stash covering the complete dirty input (including
   intended untracked files) before modifying the index or working tree.
2. Isolate each concern by exact paths or patch hunks into a named stash.
   Record its immutable object ID, base, path/hunk inventory, and dependencies.
   Use `apply` rather than `pop` so sources stay intact.
3. Verify saved diffs cover every assigned hunk with no missing or duplicated
   changes. Keep the recovery source until `04-complete-changes` verifies
   redundancy. Do not drop existing stashes or remove worktrees.

## 3. Hand off

Return the ordered concern map (ownership, dependencies, acceptance scope, test
plan/evidence, stash IDs when created, retained edits, unresolved ownership)
and the current fingerprint (regenerated only if stashes were created).

Downstream phases reuse this map without re-running discovery unless the
snapshot changes. Stop here unless the request includes the next phase.
