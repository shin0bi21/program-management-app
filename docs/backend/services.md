# Backend Services

Services own database access and business behavior. Each feature keeps them in its
`services/` folder, broken down by page component, such as
`features/staff/hours/services/calendar/`. Route handlers stay one service call.

## Choose the File

| File | Owns |
|---|---|
| `<domain>RowQuery.ts` | Shared row type, columns, joins, domain filters, and mapping |
| `<domain>ListService.ts` | Row query → filters → sorting and pagination |
| `<domain>DashboardService.ts` | Authorized dashboard summaries and aggregates |
| `<domain>Service.ts` | Record reads, saves, focused commands, and deletion |
| `<purpose>Utils.ts` | Pure calculations and transforms within the domain |

Each row-query file exports `<Domain>Row` and `get<Domain>Rows(...)`, containing
its complete `SELECT` and joins. Keep the purpose plain: “Builds rows for table
and calendar items.” Shared columns may also support writes and locked reads.

Extract existing row queries and domain filters into their owners. Reuse them for
tables, calendars, direct reads, and mutation responses where their contracts match.
Keep endpoint-specific totals and relationships with their endpoint.

Name builders `build<Domain>Filters`. Use `filterValues` for incoming selections,
`filters` for the SQL filter array, and `appliedFilters` for the combined SQL.
Add selected filters with plain `if` statements rather than nested SQL ternaries.

Keep domain work with its capability and technical helpers in `services/shared/`.
Follow the [API route pattern](api.md#find-an-api-owner) to find the service behind an endpoint.

## Compose Collection Reads

Follow **row query → filters → sorting and pagination**. The row-query owner
defines the record, the filter owner restricts the collection, and the list
service coordinates the read. Apply access scope before returning records.

Delegate pagination to the shared
[pagination owner](../../backend/src/common/services/cursorPagination.ts).
Request schemas own accepted inputs; source contracts own limits, cursor behavior,
and response shapes. Keep those details with their implementation.

Pass nullable sort values directly to pagination without empty-string or fake-date
fallbacks. Shared pagination keeps nulls last in both directions, supports null
cursors, and orders equal values by UUID in the selected direction. Complete
unpaged reads use the same `NULLS LAST` ordering.

Keep complete selector and calendar reads explicit. Mutation responses return the
same canonical rows as their lists, including server-derived fields. Cross-domain
commands return the affected rows in an endpoint-specific envelope.

## Organize SQL Projections

Write SQL across lines: `SELECT`, `FROM`, `WHERE`, joins, ordering, limits, and locks
each start on their own line. Expand `CASE` branches. Short column or value
expressions may stay inline.

Group columns by source table in join order, using stored column order. Separate
table groups with a blank line and put derived fields last. Apply the same order
to row types and `RETURNING` projections.

## Write the Public Operations First

Order public operations **get → set and focused changes → delete**, followed by
private helpers. Keep descriptive command names such as `invite` or `revoke`.
When one form creates and edits a full record, use one `set<Domain>` operation.
Follow [Save a Full Record](#save-a-full-record) for its persistence flow.

Use short numbered comments for meaningful steps, restarting at 1 in each
operation. Describe what happens in plain language: `// 1. Check the selected
programs.` or `// 2. Save the cycle.` Group related actions into one step, put the
comment before its conditional block, and leave a blank line between steps.
Do not number every statement or explain SQL mechanics in the step label.

Keep function contracts brief; explain important constraints and include one
small example. Follow [Code Documentation](../coding-standards/documentation.md).

## Save a Full Record

A `set<Domain>(data, user, id?)` operation creates a record when `id` is
omitted and replaces it when `id` is supplied. Domains whose edits accept only
changed fields (Hours, Sessions) carry the `id` in their edit input instead,
because the create and edit inputs differ.

Run the save through [`saveData`](../../backend/src/common/services/dataService.ts).
It owns the steps every save shares, so they do not drift between features:

1. Open a [transaction](#write-audit-columns) tagged with the acting user.
2. With an `id`, lock the target row and read the canonical row as `previous`.
   An unknown `id`, or one `read` returns no row for, is a `NotFoundError`,
   never a new record.
3. Call the service's `write`, which checks domain rules and saves the record.
4. Read the canonical saved row and return it.
5. Translate a violation of a constraint named in `constraints` into its 409 message.

The service supplies only what is specific to its domain:

- `read`: the feature's row query for an ID, scoped to what the user may write.
  It is also the return value.
- `write`: domain rules, then the writes. A string `id` gives it `previous`.
  For a full save, list only the editable business fields and write them with
  [`upsertRecord`](../../backend/src/common/services/dataService.ts), which owns the
  `id` conflict target. Pass fields set only at creation, such as an initial
  state, as `createOnly`. The database generates new IDs.
- `constraints`: the service's [constraint map](errors.md#add-service-context-selectively),
  when its writes can violate a named constraint.
- `lock`: only when the operation must lock rows in a set order, such as a
  session's program before the session. It replaces the target row lock.

Use `saveData` with a required `id` for existing-only commands such as status
changes and soft removal, and `deleteData` for physical deletion. This example is `setSchool`:

```ts
export async function setSchool(data: SetSchoolInput, userId: string, id?: string): Promise<SchoolRow> {
  return saveData({
    table: 'schools',
    userId,
    id,
    notFound: 'School not found',
    constraints: SCHOOL_CONSTRAINTS,
    read: getSchoolRows,
    write: trx => upsertRecord(trx, 'schools', { name: data.name }, { id }),
  });
}
```

Run network calls after the transaction commits. Avoid separate insert and
update helpers that duplicate the same field mapping and result handling. The
route returns 201 for a create and 200 for an update; the route shape is in
[Shape Full-Record Routes](api.md#shape-full-record-routes).

Document each operation's creation and missing-ID behavior in its source contract.
Existing-only commands such as moves, status changes,
and deletion continue to require their target. Multi-record workflows run in
`transaction()` and retain their relationship and external-operation rules. Keep a separate path
only where one of those contracts requires different behavior, and explain why.

Use the shared [error handler](errors.md#connect-the-error-path) for both insert
and conflict-update failures.

## Keep Writes Safe

- Use parameterized SQL and the repository's [typed errors](errors.md#choose-an-error).
- Use `sql` for the shared client and `trx` for a transaction. Reusable reads accept
  `query = sql` and use `query` for SQL tags and array helpers. Pass `trx` into
  nested operations; do not open nested transactions or add executor aliases.
- The mutation service owns permission checks and validation. Single-record
  writes take their transaction from the [record operations](#save-a-full-record).
  Multi-record workflows call [`transaction()`](#write-audit-columns) themselves;
  nested helpers take its `trx`. Never call `sql.begin` directly.
- Keep focused commands limited to their named fields. Preserve unrelated data.
- Leave references, uniqueness, and dependents to database constraints. Do not
  query for a parent, a duplicate, or a dependent row before writing; scope the
  write itself, such as `DELETE ... WHERE id = ${id} AND lead_id = ${leadId}`,
  and treat no returned row as not found. Report a violation with
  [service context](errors.md#add-service-context-selectively), as `deleteSession` does.
- Keep persistence and audit rules with the [database owner](database.md).
- Keep network calls and file rendering outside database transactions. Define
  recovery when an external operation can fail after a database change.

### Write Audit Columns

Every write to a data table runs in
[`transaction(userId, work)`](../../backend/src/common/services/dataService.ts),
including one-statement writes; `saveData` and `deleteData` open it for
single-record writes. It tags the transaction with the acting user that the
[audit triggers](database.md#record-audited-changes) record. Never name
`created_by` or `created_at` in service SQL.

- Pass the acting user: the signed-in user, or the account owner for
  self-service writes such as login bookkeeping and a password reset.
- Pass `null` for writes with no acting user, such as public intake.

```ts
await transaction(credential.userId, trx => trx`
  UPDATE user_credentials SET last_login = NOW() WHERE user_id = ${credential.userId}
`);
```

`node scripts/patterns/run-pattern-checks.ts` rejects audit columns written by hand
and `sql.begin` outside the data service.

Report services load authorized data. Renderers in the owning feature's `services/`
folder format that data, and the route connects the two. Document domain-specific contracts,
including cycle dates, assignments, and enrollment, alongside their owners.
