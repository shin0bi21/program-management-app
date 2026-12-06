# Backend Services

Services own database access and business behavior. Group them by product area and
capability, such as `services/staff/hours/`. Keep controllers thin.

## Choose the File

| File | Owns |
|---|---|
| `<domain>RowQuery.ts` | Shared row type, columns, joins, and mapping |
| `<domain>RowFilters.ts` | Domain filters shared by collection queries |
| `<domain>ListService.ts` | Row query → filters → sorting and pagination |
| `<domain>DashboardService.ts` | Authorized dashboard summaries and aggregates |
| `<domain>Service.ts` | Record reads, saves, focused commands, and deletion |
| `<purpose>Utils.ts` | Pure calculations and transforms within the domain |

Each row-query file exports `<Domain>Row` and `get<Domain>Rows(...)`, containing
its complete `SELECT` and joins. Keep the purpose plain: “Builds rows for table
and calendar items.” Shared columns may also support writes and locked reads.

Extract existing row queries and domain filters into their owners. Reuse them for
tables, calendars, direct reads, and mutation responses where their contracts match.
Keep endpoint-specific totals and relationships with their endpoint. A collection
with no domain filters needs no empty filter file.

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
[pagination owner](../../backend/src/services/shared/cursorPagination.ts).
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
because the create and edit inputs differ. Run these steps in one transaction:

1. Authorize the save. With an `id`, lock the previous canonical row
   (`${get<Domain>Rows(...)} FOR UPDATE OF <alias>`); an unknown or inaccessible
   `id` is a `NotFoundError`, never a new record.
2. Validate referenced records and lifecycle rules.
3. Write once with `INSERT ... ON CONFLICT (id) DO UPDATE`. Map only validated
   editable fields; on conflict, preserve creation metadata and unrelated
   lifecycle fields, and record the editor (see [audit columns](#write-audit-columns)).
4. Read the canonical saved row with `get<Domain>Rows` through `trx`.
5. Write one audit row from the canonical previous row to the saved row
   (`INSERT` or `UPDATE`), then return the saved row.

Write the operation in this form. Name the locked row `previous`, the write
result `written`, and the canonical row `saved`. Create the `transactionId`
inside the transaction with `crypto.randomUUID()` from `import crypto from 'crypto'`.
List only the editable business fields in `values` and write them with
[`upsertRecord`](../../backend/src/services/shared/auditRow.ts). It owns the
`id` conflict target and writes the audit columns through the
[audit column helpers](#write-audit-columns); pass fields set only at creation, such as an initial state, as
`createOnly`. The database generates new IDs.
This example is trimmed from `setTask`, which also applies its write scope and closed-task rule:

```ts
export async function setTask(input: SetTaskInput, user: AccessTokenPayload, id?: string) {
  // 1. Check the assignee.
  assertTaskWriteAccess(user, input.staffId);

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

    // 2. Lock the existing task as the audit's previous value.
    let previous: TaskRow | undefined;
    if (id) {
      [previous] = await trx<TaskRow[]>`
        ${getTaskRows(user, trx`task.id = ${id}`, trx)}
        FOR UPDATE OF task
      `;
      if (!previous) throw new NotFoundError('Task not found');
    }

    // 3. Check the selected staff member and program.
    await assertStaffActive(input.staffId, trx);

    // 4. Save the task, preserving its lifecycle and creation metadata.
    const values = { staffId: input.staffId, title: input.title };
    const [written] = await upsertRecord(trx, 'tasks', values, { id, userId: user.userId, createOnly: { state: 'open' } });
    if (!written) throw new InternalServerError('Task save returned no record');

    // 5. Read and audit the canonical saved task.
    const [saved] = await getTaskRows(user, trx`task.id = ${written.id}`, trx);
    if (!saved) throw new InternalServerError('Saved task record is unavailable');
    await audit(trx, user.userId, transactionId, 'tasks', saved.id, previous ? 'UPDATE' : 'INSERT',
      previous ? { ...previous } : null, { ...saved });

    return saved;
  });
}
```

Run network calls after the transaction commits. Avoid separate insert and
update helpers that duplicate the same field mapping and result handling. The
controller returns 201 for a create and 200 for an update; the route shape is in
[Shape Full-Record Routes](api.md#shape-full-record-routes).

Document each operation's creation and missing-ID behavior in its source contract.
Existing-only commands such as moves, status changes,
and deletion continue to require their target. Multi-record workflows retain
their relationship, audit, and external-operation rules. Keep a separate path
only where one of those contracts requires different behavior, and explain why.

Use the shared [error handler](errors.md#connect-the-error-path) for both insert
and conflict-update failures. Translate a known database constraint only once,
where the service can give it domain meaning.

## Keep Writes Safe

- Use parameterized SQL and the repository's [typed errors](errors.md#choose-an-error).
- Use `sql` for the shared client and `trx` for a transaction. Reusable reads accept
  `query = sql` and use `query` for SQL tags and array helpers. Pass `trx` into
  nested operations; do not open nested transactions or add executor aliases.
- The mutation service owns permission checks, validation, transaction boundaries,
  locking, and audits. Nested helpers participate in that operation.
- Keep focused commands limited to their named fields. Preserve unrelated data.
- Keep persistence and audit rules with the [database owner](database.md).

### Write Audit Columns

Every user-made write records who made it through
[`auditRow`](../../backend/src/services/shared/auditRow.ts); never name
`created_by`, `updated_by`, or `updated_at` in service SQL.

- Spread `createRowAudit(userId)` into each inserted row object. It sets
  `created_by` and `updated_by`; the column defaults set both timestamps.
- Add `updateRowAudit(trx, userId)` to every `UPDATE ... SET` and
  `ON CONFLICT ... DO UPDATE SET`. It sets `updated_at = NOW()` and `updated_by`.
- Pass the acting user: the signed-in user, or the account owner for
  self-service writes such as a password reset.
- Writes with no acting user, such as public intake, leave the creator columns null.
- System and log tables (tokens, auth codes, `audit_log`, `auth_log`) have no audit columns.

```ts
await trx`INSERT INTO schools ${trx({ name, ...createRowAudit(user.userId) })}`;
await trx`UPDATE schools SET name = ${name}, ${updateRowAudit(trx, user.userId)} WHERE id = ${id}`;
```

`node scripts/patterns/run-pattern-checks.ts` rejects audit columns written by hand.
- Keep network calls and file rendering outside database transactions. Define
  recovery when an external operation can fail after a database change.

Report services load authorized data. Renderers under `src/reports/` format that
data, and controllers connect the two. Document domain-specific contracts,
including cycle dates, assignments, and enrollment, alongside their owners.
