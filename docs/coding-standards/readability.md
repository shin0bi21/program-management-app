# Code Readability

## Names and Expressions

- Name intermediate values and decisions instead of packing several operations inline.
- Include units where relevant: `durationMinutes`, `totalCents`.
- Call the signed-in account `user`. Use `userId` for its ID, or `currentUserId`
  when `userId` already identifies the target account in the same scope.
- Avoid repeated derivation and chains of lookups, fallbacks, and transformations.
- Keep simple, immediately understandable expressions inline.
- Name throwing guards `assert<Resource><Condition or Operation>`, with the
  resource first: `assertProgramCycleAccess`, `assertStaffReadAccess`,
  `assertAccountCreationAccess`, or `assertStaffActive`.
- Reserve `can…`, `is…`, and `has…` for boolean checks. Assertions return normally
  when their condition holds and throw when it fails; avoid `assertCan…` names.
- Keep descriptive condition names such as `assertProgramExists`,
  `assertAssignmentUnused`, and `assertYouthEligibility`. General script and test
  assertions such as `assertInside` and `assertOrdered` may name the condition
  directly.

```ts
const hasEditPermission = permissions.includes('records:edit');
const isReportingPeriodClosed = reportingPeriod.status === 'closed';

// Archived records remain editable until the reporting period closes.
const canEdit = hasEditPermission && !isReportingPeriodClosed;
```

## Branching

- Use guards and `if` statements for multiple decisions.
- Avoid nested ternaries and mixed operators that obscure precedence.
- Use a simple ternary for one clear choice.

```ts
if (!hasViewPermission) return 'unavailable';
if (isLoading) return 'loading';

return records.length === 0 ? 'empty' : 'ready';
```

## Reading Order and Spacing

- Follow execution or lifecycle order within functions, methods, and callbacks.
- Separate distinct phases with blank lines: lookups, guards, derived values,
  validation, state changes, and side effects.
- Follow actual dependencies; validate before mutation where required.
- Keep related statements together. Omit unused phases and empty section headings.

## Abstractions

- Extract helpers for distinct responsibilities or contracts; keep cohesive flows together.
- Avoid layers added solely to shorten functions or meet a line count.
- Inline a helper that only renames one call, such as a row query filtered to one ID,
  or that shares a short field list between two callers. A repeated short list reads
  more clearly than another layer.
- Add memoization, callback indirection, or caching only for a required identity
  contract or demonstrated benefit.

## SQL Queries

- Format multi-clause SQL one clause per line with each keyword inline with its
  expression (not hanging alone on its own line).
- Indent additional `AND` / `OR` conditions two spaces under `WHERE`.
- In shell scripts, prefer `psql` heredocs (`<<'SQL'`) over inline `-c` strings
  so multi-clause queries stay readable and `:'var'` bindings interpolate safely.

```sql
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = :'database_name'
  AND pid <> pg_backend_pid();
```
