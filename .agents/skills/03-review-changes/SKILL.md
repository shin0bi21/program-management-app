---
name: 03-review-changes
description: Review one concern on its branch against its scaffold and layer guide. Report findings without editing or shipping.
---

# 03 Review Changes

Review one concern without changing code, Git or GitHub. If the user approves
fixes, make them with
[01-implement-changes](../01-implement-changes/SKILL.md), then review again.

1. Check that the branch holds only this concern, counting committed, staged,
   unstaged and untracked changes.
2. Read every changed file in full, including its unchanged code. Compare it
   with the layer's scaffold and its
   [frontend](../../../docs/frontend/README.md) or
   [backend](../../../docs/backend/README.md) guide. When nearby code disagrees
   with the guide, follow the guide.
3. Trace the changed behavior through its callers: success, empty, loading,
   error, permission and cleanup.
4. Check the tests against the guide's **Test** section. Flag missing,
   duplicate or misplaced ones.
5. Flag any shared configuration change the user hasn't approved, including
   ESLint suppressions.
6. Report findings by severity, each with its file and line, impact and
   smallest fix. Keep optional suggestions separate, and say what only CI can
   confirm. Stop here.
