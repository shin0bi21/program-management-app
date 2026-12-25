# Workflows

Choose the guide for the requested task. Implementation, review, and shipping
have separate stopping points; production release requires explicit authorization.

| Task | Guide |
|---|---|
| Populate the local stack with production records | [Refresh Local Data](refresh-data.md) |
| Replace migration history with a current PostgreSQL init | [Reset Migrations](reset-migrations.md) |
| Choose focused tests and understand suite ownership | [Testing](testing.md) |
| Implement, isolate, review, ship, and clean up changes | [Phase order](../../../AGENTS.md#canonical-documentation); [Implement](../../../.agents/skills/01-implement-changes/SKILL.md), [Isolate](../../../.agents/skills/02-isolate-changes/SKILL.md), [Review](../../../.agents/skills/03-review-changes/SKILL.md), [Ship](../../../.agents/skills/04-ship-changes/SKILL.md), [Complete](../../../.agents/skills/05-complete-changes/SKILL.md) |
| Understand required checks, diagnose CI, or change automation | [Continuous Integration](ci.md) |

## Reports

Run from the repository root. Append `-- --help` to a command for its options and examples.

| Task | Command and source |
|---|---|
| Inspect branch and working-tree changes and their selected checks | [npm run report:changes](../../../scripts/reports/file-changes-report.ts) |
| Compare completed CI checks and production deployments | [npm run report:ci-history](../../../scripts/reports/ci-history-report.ts) |
| Count repository lines by file type | [npm run report:loc](../../../scripts/reports/loc-report.ts) |
