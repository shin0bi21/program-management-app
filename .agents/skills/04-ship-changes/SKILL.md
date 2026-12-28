---
name: 04-ship-changes
description: Commit, push, open a PR to develop, wait for required checks, and squash-merge one explicitly approved and reviewed concern. Hand off post-merge cleanup to 05-complete-changes.
---

# 04 Ship Changes

Ship one reviewed, explicitly approved concern into `develop`.
Follow [Testing](../../../docs/local-development/workflows/testing.md) for local
verification and [CI](../../../docs/local-development/workflows/ci.md) when
changing CI topology or required checks.

Keep all Git and GitHub mutations serial in one workflow.

## 1. Confirm review gate

1. Require clean review evidence from
   [03-review-changes](../03-review-changes/SKILL.md) for the exact branch
   diff: no unresolved high- or medium-severity findings, and each low-severity
   finding fixed, accepted, or explicitly deferred.
2. Confirm the active branch is `<issue-number>-<short-description>` based on
   `develop` and matches the isolated concern from
   [02-isolate-changes](../02-isolate-changes/SKILL.md).

## 2. Verify, commit, and open PR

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

## 3. Wait for checks, merge, and sync base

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

## 4. Hand off to completion

Pass the issue, branch, PR, merged commit, verification summary, and any source
stashes/worktrees to [05-complete-changes](../05-complete-changes/SKILL.md).
End-to-end shipping requests proceed directly to completion; requests limited
to commit/push/merge stop here.
