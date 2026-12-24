# 3. Write the Service

Services own database access and business behavior: SQL, domain rules,
transactions, locking, and external coordination. Place each service as shown in
[Feature Structure](README.md#feature-structure).

## Build Row Queries

Keep a row query in the service that owns its `SELECT` and joins. When several
capabilities use those rows, export `get<Domain>Rows(...)` from the feature's
`common/services/`. The same projection can support writes and locked reads.

Extract existing row queries and domain filters into their owners, and reuse them
for tables, calendars, direct reads, and mutation responses where their contracts
match. Keep endpoint-specific totals and relationships with their endpoint.

Name filter builders `build<Domain>Filters`. Use `filterValues` for incoming
selections, `filters` for the SQL filter array, and `appliedFilters` for the
combined SQL. Add selected filters with plain `if` statements rather than nested
SQL ternaries.

## Compose Collection Reads

Follow **row query → filters → sorting and pagination**. The row-query owner defines
the record, the filter owner restricts the collection, and the table or calendar
service coordinates the read. Apply [access scope](02-access.md#put-authority-in-one-place)
before returning records.

Delegate pagination to the shared
[pagination owner](../../backend/src/common/services/cursorPagination.ts). Request
schemas own accepted inputs; the source contract owns limits, cursor behavior, and
response shapes.

Pass nullable sort values directly to pagination without empty-string or fake-date
fallbacks. Shared pagination keeps nulls last in both directions, supports null
cursors, and orders equal values by UUID in the selected direction. Complete
unpaged reads use the same `NULLS LAST` ordering.

Keep complete selector and calendar reads explicit. Mutation responses return the
same canonical rows as their lists, including server-derived fields. Cross-domain
commands return the affected rows in an endpoint-specific envelope.

## Organize SQL Projections

Write SQL across lines: `SELECT`, `FROM`, `WHERE`, joins, ordering, limits, and
locks each start on their own line. Expand `CASE` branches. Short column or value
expressions may stay inline.

Group columns by source table in join order, using stored column order. Separate
table groups with a blank line and put derived fields last. Apply the same order to
row types and `RETURNING` projections.

## Order the Public Operations

Order public operations **get → set and focused changes → delete**, followed by
private helpers. Keep descriptive command names such as `invite` or `revoke`.

Use short numbered comments for meaningful steps, restarting at 1 in each
operation. Describe what happens in plain language: `// 1. Check the selected
programs.` or `// 2. Save the cycle.` Group related actions into one step, put the
comment before its conditional block, and leave a blank line between steps. Do not
number every statement or explain SQL mechanics in the step label.

Keep function contracts brief; explain important constraints and include one small
example. Follow [Code Documentation](../coding-standards/documentation.md). Document
each operation's creation and missing-ID behavior in its source contract.

## Save a Full Record

When one form creates and edits a record (including partial updates such as
calendar drags), use one `set<Domain>(data, user, id?)` operation: it creates
the record when `id` is omitted and updates only the provided fields when `id` is
supplied. The route returns 201 for `POST /` and 200 for `PATCH /:id`; see
[Shape Full-Record Routes](04-routes.md#shape-full-record-routes). Add a
separate `PATCH /:id/<part>` route (`set<Domain><Part>(id, input, user)`) only
when a change needs its own contract, transition guard, or side effects (such as
`PATCH /:id/status`).

Run the save through the flat helpers in
[`dataService.ts`](../../backend/src/common/services/dataService.ts):

1. **`transaction(userId, operation, constraints?)`:** opens an audited
   [transaction](#run-writes-in-a-transaction) tagged with the acting user and
   translates any constraint violation named in `constraints` into its 409 message.
2. **`setRow(trx, table, values, id?)`:** executes an explicit `INSERT` (when `id`
   is omitted) or `UPDATE` (when `id` is set). Table names and camelCase column
   keys are checked against generated `database.ts` types. For fields set only
   on create, merge them at the caller when `id` is omitted:
   `const values = id ? editable : { ...editable, status: 'open' };`.
3. **`deleteRow(trx, table, id)`:** deletes the row by ID after `lockRow` has
   locked and authorized it.
4. **`lockRow(trx, table, id, read, notFound)`:** locks the target row
   (`FOR UPDATE`), runs `read()`, and throws `NotFoundError(notFound)` if no row
   is returned. Call this on updates and deletes so unknown or unwritable IDs fail
   with 404 before modifying anything. Features that must lock related rows in a
   fixed order first (such as a session's program before the session) call their
   own lock helper and read directly.
5. **`validateRow(rows, table)`:** returns the row read back after `setRow` or
   throws `InternalServerError` when none is returned.

After `setRow`, read back the canonical row with the feature's row query (without
re-checking write scope) and pass it through `validateRow`. Use `PATCH /:id`
with `set<Domain>` when a resource updates only the fields sent (or
`PATCH /:id/<part>` when a field needs separate validation or side effects) so
concurrent edits on unrelated fields are not clobbered. The
[mutation scaffold](README.md#scaffold-a-feature-owner) prints an outline for
each.

Avoid separate insert and update helpers that duplicate the same field mapping and
result handling. Multi-record workflows run in `transaction()` and keep their
relationship and external-operation rules. Keep a separate path only where one of
those contracts requires different behavior, and explain why.

## Run Writes in a Transaction

Every write to a data table runs in
[`transaction(userId, operation, constraints?)`](../../backend/src/common/services/dataService.ts),
including one-statement writes. It tags the transaction with the acting user that
the [audit triggers](01-database.md#record-audited-changes) record, so never name
`created_by` or `created_at` in service SQL.

- Pass the acting user: the signed-in user, or the account owner for self-service
  writes such as login bookkeeping and a password reset.
- Pass `null` for writes with no acting user, such as public intake.
- Use `sql` for the shared client and `trx` (typed `TransactionSql` from
  [`client.ts`](../../backend/src/common/db/client.ts)) inside a transaction.
  Reusable reads accept `query: QuerySql = sql` (`typeof sql | TransactionSql`)
  and use `query` for SQL tags and array helpers.
- Pass `trx` into nested operations; do not open nested transactions or add
  local executor aliases. ESLint rejects `sql.begin` outside the data service.

```ts
await transaction(credential.userId, trx => trx`
  UPDATE user_credentials SET last_login = NOW() WHERE user_id = ${credential.userId}
`);
```

## Keep Writes Safe

- Use parameterized SQL and the repository's [typed errors](05-errors.md#choose-an-error).
- Keep focused commands limited to their named fields. Preserve unrelated data.
- Leave references, uniqueness, and dependents to database constraints. Do not query
  for a parent, a duplicate, or a dependent row before writing; scope the write
  itself, such as `DELETE ... WHERE id = ${id} AND lead_id = ${leadId}`, and treat
  no returned row as not found. Report a violation with a
  [constraint map](05-errors.md#translate-constraint-violations), as `deleteSession`
  does.
- Keep network calls and file rendering outside database transactions, after the
  commit. Define recovery when an external operation can fail after a database
  change.

## Render Reports

Report services load authorized data. Renderers in the owning feature's `services/`
folder format it, and the route connects the two. Document domain-specific
contracts, including cycle dates, assignments, and enrollment, beside their owners.
