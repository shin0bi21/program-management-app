---
name: 01-implement-changes
description: Implement one feature or fix from its scaffold and layer guide. Leave the changes unstaged and the tests to CI, and stop before isolating or shipping.
---

# 01 Implement Changes

Implement one scoped change, following [AGENTS.md](../../../AGENTS.md).

1. Check the scaffold for each layer you change:
   `npm run scaffold:frontend -- --help` or `npm run scaffold:backend -- --help`.
   Use it for new files, and match its structure when editing existing ones.
2. Read the guide for that layer or component, starting from
   [Frontend](../../../docs/frontend/README.md) or
   [Backend](../../../docs/backend/README.md).
3. Make the change and write or update its tests. Ask before changing shared
   configuration: ESLint rules or suppressions, `tsconfig`, or CI workflows.
4. Read the finished diff in full against the guides.
5. Leave the edits **unstaged**, then summarize the changed files, open
   questions and risks, and say that the tests haven't run yet. Stop here.
