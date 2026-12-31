---
name: 01-implement-changes
description: Implement one feature or fix following repository owner guides and scaffolds. Keep changes unstaged, avoid unapproved global config edits, leave tests and lint to CI, and stop before isolating or shipping.
---

# 01 Implement Changes

Implement one scoped change using repository standards and existing scaffolds,
following the guardrails in [AGENTS.md](../../../AGENTS.md#canonical-documentation).

## 1. Read owner guides and scaffolds first

1. For frontend work, start at [Frontend](../../../docs/frontend/README.md) and
   follow its numbered development flow, the affected component's guide, the
   matching scaffold (if any), and existing sibling implementations.
2. For backend work, start at [Backend](../../../docs/backend/README.md) and
   follow the numbered guide for each layer you change, its scaffold (if any),
   and existing sibling implementations.
3. For scripts, match the closest existing one in `scripts/`.
4. Review the full contract of every file you change, preserving behavior and
   existing conventions.

## 2. Respect scope and global-file boundaries

- Never modify global configuration or rules without explicit user approval,
  including ESLint config/`ignores`, `eslint-disable` suppressions, root
  `tsconfig`, pinned runtime/framework/TypeScript versions, or CI workflows.
  Fix the underlying violation or stop and ask instead.
- Keep changes minimal and scoped to the requested task; do not mix unrelated
  cleanups or refactors into the working tree.

## 3. Stop for handoff

1. Write or update the tests, but don't run tests, lint, or type checks.
   [CI](../../../.github/workflows/ci.yml) runs them once the branch is pushed.
2. Read the finished diff in full and check it against the guides.
3. Leave all edits **unstaged** on the active branch and summarize the changed
   files and any open questions or risks. Say that the tests haven't run yet.
4. Stop here. Do not invoke `02-isolate-changes`, `03-review-changes`, or
   `04-ship-changes` unless the user explicitly asks to move forward.
