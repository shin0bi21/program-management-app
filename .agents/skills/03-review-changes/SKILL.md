---
name: 03-review-changes
description: Review one isolated concern on its branch against canonical owner guides and scaffolds. Report pattern evidence, behavioral findings, unapproved global-file edits, and verification gaps without editing or shipping.
---

# 03 Review Changes

Review one isolated concern on one branch. This skill is read-only: do not
stash, restore, edit code/tests/docs, commit, or mutate Git/GitHub. When fixes
are authorized, return findings to implementation, then re-review the changed
diff.

## 1. Confirm the input

1. Reuse the concern map, branch, issue, and fingerprint from
   [02-isolate-changes](../02-isolate-changes/SKILL.md). Run
   `node scripts/reports/file-changes-report.ts --json` only if no current
   snapshot was handed off or the tree may have changed.
2. Verify the concern is isolated on its target branch (not mixed or still
   stashed). Inspect the branch's committed delta plus staged, unstaged, and
   untracked concern changes; exclude unrelated changes.
3. Review by reading; CI runs the tests, lint, and type checks. Flag any
   unapproved global config edits, ESLint `ignores`, or `eslint-disable` suppressions — never add or approve them silently.

## 2. Apply owner guides with evidence

Follow the narrowest canonical owner guide instead of duplicating its rules here:

| Review surface | Contract |
|---|---|
| Frontend structure and composition | [Frontend routing](../../../docs/frontend/README.md) and the affected component's guide, [frontend architecture](../../../scripts/architecture/frontend.ts), [frontend scaffolds](../../../scripts/scaffold/frontend/index.ts) (`npm run scaffold:frontend -- --help`), and [ESLint rules](../../../eslint.config.js) |
| Backend behavior and layers | [Backend routing](../../../docs/backend/README.md) and the affected service/policy/data/API guide |
| Types and data shapes | [Define the Contract](../../../docs/backend/README.md#define-the-contract) |
| Runnable scripts and helpers | The closest existing script in `scripts/` |
| Tests | The test section of the affected layer's [frontend](../../../docs/frontend/README.md) or [backend](../../../docs/backend/README.md) guide |
| CI behavior | [ci.yml](../../../.github/workflows/ci.yml) |

Review every changed file in full (including unchanged functions, helpers, and
tests) per [AGENTS.md](../../../AGENTS.md#canonical-documentation). Record a
compact comparison for each affected responsibility:

| Owner/rule | Changed file or function | Reference | Assessment |
|---|---|---|---|
| Canonical guide and rule | Exact owner inspected | Closest matching implementation or scaffold (if any) | Aligned, mismatch, or unverified, with reason |

Lint proves only automated rules — not owner placement, composition,
readability, or test ownership. Do not copy inconsistent nearby code over the
canonical rule.

## 3. Assess behavior and test value

Trace the changed behavior across affected callers and contracts (success,
empty, loading, error, permission, cancellation, concurrency, cleanup paths as
applicable). Review tests in changed files against
the affected layer's guide
for redundant, misplaced, or implementation-coupled coverage.

## 4. Report and hand off

Lead with findings ordered by severity (file/line, violated rule or behavior,
impact, smallest correction). Separate confirmed defects, optional suggestions,
and genuine guidance gaps. Include branch, base, concern ID, pattern
comparison, acceptance status, fingerprint, and anything only CI can confirm.
Say "no findings" only for inspected scope.

Stop here. Return clean evidence to the caller; enter
[04-ship-changes](../04-ship-changes/SKILL.md) only with explicit user approval.
