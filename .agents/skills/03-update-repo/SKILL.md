---
name: 03-update-repo
description: Ship one prepared concern through a GitHub issue, issue-numbered branch, verification, commit, PR, checks, and squash-merge to develop.
---

# 03 Update Repo

Ship one concern at a time into `develop` without losing unrelated work.
Follow [Testing](../../../docs/local-development/workflows/testing.md) for local
verification and [CI](../../../docs/local-development/workflows/ci.md) when
changing CI topology or required checks.

Keep all Git and GitHub mutations serial in one workflow. Preparation (issue,
branch, restore) never implies commit/PR/merge approval.

## Production boundary

This skill stops at `develop`. Never target `main`, merge `develop` into `main`,
trigger/rerun production deploys, or access the live server unless the current
request explicitly authorizes deployment (see
[AGENTS.md](../../../AGENTS.md#canonical-documentation)).

## 1. Confirm the input

1. Reuse the map and fingerprint from `01-map-changes` (run
   `node scripts/reports/file-changes-report.ts --json` only if missing or
   potentially stale). Check for existing Issues/PRs covering the work.
2. When resuming delivery after review, require clean review evidence for the
   exact branch diff: no unresolved high- or medium-severity findings, and each
   low-severity finding fixed, accepted, or explicitly deferred.

## 2. Prepare branch and restore concern

1. Create or reuse a GitHub Issue with scope and acceptance criteria.
2. From synchronized `develop`, create `<issue-number>-<short-description>`
   (do not prepare the next concern branch while the current concern is open).
3. If the concern came from a stash, `apply` (not `pop`) that stash onto the
   branch and verify restored paths/hunks. For a single concern already in the
   working tree or on the branch, skip ceremonial stashing. If the base drifted,
   reconcile only this concern's delta.
4. Pause for `02-review-changes` on the restored branch diff before committing
   when review has not yet covered it.

## 3. Verify, commit, and open PR

1. Run `npm run lint`, plus `node scripts/ci/check-migrations.ts` when changing
   `backend/db/`, and the concern's narrow authoritative test suites (reuse
   exact-diff evidence where valid).
2. Fix or route branch-introduced failures; re-review changed behavior and
   rerun only affected checks.
3. Check `git diff --check`, the final diff, and `git status`. Commit concisely
   referencing the issue.
4. Push and open a PR targeting `develop` with `Closes #<issue-number>`. For
   multiline Markdown bodies, write to a temp file and use
   `gh pr create --body-file <path>`, then remove the temp file.

## 4. Wait for checks, merge, and sync base

1. Check required CI registration. Treat `no checks reported` as pending or
   blocked (reopen the PR if GitHub failed to trigger checks).
2. Wait for all required checks to pass using a bounded watch (e.g.
   `gh pr checks <number> --watch --interval 15` with a timeout). If a check
   stalls or Actions is degraded, inspect the run and report the blocker instead
   of bypassing branch protection.
3. Squash-merge into `develop`: `gh pr merge <number> --squash --delete-branch`.
   Never use regular merge or rebase merge for feature PRs into `develop`.
4. Return the main checkout to `develop`, fast-forward from `origin/develop`,
   and confirm it is clean and synced.

## 5. Hand off to completion

Pass the issue, branch, PR, merged commit, verification summary, and any source
stashes/worktrees to [04-complete-changes](../04-complete-changes/SKILL.md).
End-to-end shipping requests proceed directly to completion; requests limited
to commit/push/merge stop here.
