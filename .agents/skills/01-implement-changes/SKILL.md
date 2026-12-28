---
name: 01-implement-changes
description: Implement one feature or fix following repository owner guides and scaffolds. Keep changes unstaged, avoid unapproved global config edits, verify lint and affected tests, and stop before isolating or shipping.
---

# 01 Implement Changes

Implement one scoped change using repository standards and existing scaffolds,
following the guardrails in [AGENTS.md](../../../AGENTS.md#canonical-documentation).

## 1. Read owner guides and scaffolds first

1. For frontend work, follow
   [frontend architecture](../../../scripts/architecture/frontend.ts), the
   matching scaffold (`npm run scaffold:frontend -- --help`), ESLint rules,
   coding standards, and the target component's source contracts and colocated
   tests.
2. For backend work, start at [Backend](../../../docs/backend/README.md) and
   follow its numbered development flow, matching scaffold (if any), and
   existing sibling implementations.
3. For scripts, follow [Script Structure](../../../docs/coding-standards/scripts.md).
4. Review the full contract of every file you change, preserving behavior and
   existing conventions.

## 2. Respect scope and global-file boundaries

- Never modify global configuration or rules without explicit user approval,
  including ESLint config/`ignores`, `eslint-disable` suppressions, root
  `tsconfig`, pinned runtime/framework/TypeScript versions, or CI workflows.
  Fix the underlying violation or stop and ask instead.
- Keep changes minimal and scoped to the requested task; do not mix unrelated
  cleanups or refactors into the working tree.

## 3. Verify and stop for handoff

1. Run `npm run lint` (or lint on the affected features) and the narrowest
   authoritative test suites from
   [Testing](../../../docs/local-development/workflows/testing.md).
2. Run typecheck/build when contracts, types, or dependencies changed.
3. Leave all edits **unstaged** on the active branch and summarize the changed
   files, verification results, and any open questions or risks.
4. Stop here. Do not invoke `02-isolate-changes`, `03-review-changes`, or
   `04-ship-changes` unless the user explicitly asks to move forward.
