# Database and Migrations

## Create a Migration

1. Add structural SQL under `backend/db/schema/migrations/` or seed/backfill SQL under `backend/db/data/migrations/`, named `YYYY-MM-DD_#_description.sql`. Use the date written, an integer starting at 1 for that date, and a short snake_case description. Filenames must be unique across both folders; all files run in one lexicographic order.
2. Encode the persistence contract and use the base-table pattern below for new data tables.
3. Update seeds and fixtures for required fields and relationships.
4. Apply the migration and regenerate database types using the [migration commands below](#apply-local-migrations).
5. Verify status and checksums, exercise the migration on a fresh test database, and query important constraints or migrated values directly.

## Apply Local Migrations

Starting the `backend` container runs `npm run db:migrate` automatically before the server listens.
To apply pending migrations to a running local database, run from the project root:

```bash
docker compose exec backend npm run db:migrate
```

`db:migrate` regenerates `backend/src/common/types/database.ts`. If generation fails
after migration succeeds, run `docker compose exec backend npm run db:types`.

Check migration state with:

```bash
docker compose exec backend npm run db:migrate -- --dry-run
```

## Keep Migration History Immutable

Once a migration is committed or applied to a shared environment, never edit or rename it. Add a forward migration instead. The [reset migrations workflow](../workflows/delivery/reset-migrations.md) is the sole exception for retiring history: after migrations have been deployed to production, it replays the current SQL catalog in disposable temporary databases, dumps verified `init.sql` files, and records the retired checksums in `backend/db/baseline.json`. Uncommitted migrations used only in confirmed-disposable local databases may be folded before shipping; reset every affected database to match the final checksums. Keep independently shippable concerns in separate migrations.

Write the final migration from the last committed schema to the intended result. When preserving local data during a draft reset, verify the old draft checksums, apply the equivalent changes to each affected local database, and reconcile those draft ledger rows in the same transaction. Replay the final migration on a fresh database with representative old values and compare the result. Run `db:migrate -- --dry-run --check` against each reconciled database.

The runner applies each file and its tracking record in one transaction. A failed file rolls back; previously applied files remain committed. An advisory lock prevents parallel migration runs, and strict checksum validation rejects changed or missing applied files. When `public.schema_migrations` matches `backend/db/baseline.json`'s `replaces` list 1-for-1 (exact versions and checksums), `db:migrate` atomically swaps the ledger to the new `init.sql` checksums before applying any newer increments; any mismatch aborts with drift errors. Use `db:migrate -- --dry-run` to inspect the same plan without applying it, and add `--check` for a nonzero exit on pending work. `db:status` remains an alias for dry-run mode. Runner details live in [update-schemas.ts](../../backend/db/scripts/update-schemas.ts).

The schema runner, reset-migrations workflow, and migration immutability check use the same
[migration catalog](../../backend/db/scripts/helpers/read-migrations.ts) for file discovery,
safe paths, baseline `replaces` validation, and shared schema/data ordering. Keep those rules
in the catalog so maintenance commands cannot accept a different history.

## Create a Data Table

Every new data table, including link tables, uses `LIKE base_table INCLUDING ALL` for creation audit columns (`created_by`, `created_at`) and their defaults. Define `id` explicitly first when the table uses a UUID primary key; it is not part of `base_table`. Place `LIKE base_table` after the business columns so `created_by` and `created_at` come last. Do not redefine `created_by` or `created_at`, and do not add `updated_by` or `updated_at` (all edits live in `audit_log`). In the same migration, attach the [audit triggers](#record-audited-changes) with `SELECT enable_audit('public.posts');`. Only system, log, and UI-preference tables, such as tokens, auth codes, `user_preferences`, `audit_log`, and `auth_log`, omit the triggers (`audit_log` carries `created_by` and `created_at`; `user_preferences` keeps only `created_at`); the [data service test](../../backend/src/common/services/dataService.test.ts) lists them and fails for any other table without the triggers.

```sql
CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  LIKE base_table INCLUDING ALL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_posts_user_id ON posts(user_id);
```

## Keep Column Order

Store a data table's columns in its record order:

1. `id` (or natural composite key columns on link tables).
2. Business columns in the order its frontend table displays them, then the remaining form fields in form order.
3. Lifecycle and relationship columns the record does not display.
4. Creation audit columns last: `created_by`, `created_at`.

PostgreSQL appends `ADD COLUMN` after the audit columns. When a migration adds a
business column to an existing table, rebuild the table in the same migration so
the order holds: copy it into a reordered definition, then restore every
constraint, index, trigger, comment, and foreign key under its original name.
Compare `pg_dump --schema-only` before and after; only the intended columns
should differ. `users` is exempt: its many incoming foreign keys make a rebuild
costlier than its `role_id` position.

Row types and `SELECT`/`RETURNING` projections follow stored order
([SQL projections](services.md#organize-sql-projections)). The generated
`backend/src/common/types/database.ts` stays alphabetical; do not reorder it by hand.

Choose deletion behavior for the actual domain; cascading is appropriate only when dependent history may be removed. Audit timestamps are always `NOT NULL`.

## Persistence Design Contract

- Encode current invariants with foreign keys, unique and check constraints, required columns, indexes, and deliberate deletion behavior.
- Model current cardinality directly. A required single owner belongs on the parent as a non-null foreign key; use a relationship table only when zero/many relationships, independent relationship metadata, or relationship history is part of the current contract. A uniqueness constraint on a child row enforces at most one, not exactly one.
- Do not weaken current constraints for a hypothetical future workflow. Model a materially different backlog, draft, or unassigned lifecycle only when that workflow is approved.
- Choose cascade, restrict, set-null, archive, or soft-delete behavior from the product's historical-record contract rather than convenience.

## Business Dates and Clock Times

Follow [Dates and Times](../workflows/date-and-time.md) for value types, precision,
inclusive bounds, serialization, date arithmetic, and timezone boundaries.
Enforce Session date bounds, same-day time ordering, and whole-minute Session /
program default times with database checks as well as request validation.
The shared database client handles `DATE` values as strings without changing
the database or connection timezone. Use `CURRENT_DATE` for current-day
business rules and return date columns directly. Type generation uses `--date-parser string`; timestamps
remain exact instants. New audit snapshots preserve date-only strings; historical
snapshots are not rewritten.

## Update Enumerated Fields

An enumerated application field has one contract spread across the database constraint, backend validation and labels, frontend types and options, tests, and seeds. Update all of those owners together; changing only the displayed label leaves an obsolete value in the API and database.

### Text Columns Constrained with `CHECK`

Most finite-value fields in this repository use `TEXT` plus a named `CHECK` constraint. Rename a value in one atomic forward migration by temporarily removing the constraint, migrating stored rows, and recreating the complete constraint:

```sql
ALTER TABLE time_entries DROP CONSTRAINT time_entries_category_check;

UPDATE time_entries
SET category = 'outreach'
WHERE category = 'promotion';

ALTER TABLE time_entries
  ADD CONSTRAINT time_entries_category_check
  CHECK (category IN ('session', 'planning_prep', 'outreach'));
```

Do not support both spellings merely to avoid migrating data. After the migration, backend validation and frontend types should accept only the new value. Verify the actual constraint name in the defining migration or PostgreSQL catalog rather than guessing it.

### Native PostgreSQL Enum Types

For a true PostgreSQL enum value rename, use PostgreSQL's native operation; existing rows are updated by the type itself:

```sql
ALTER TYPE attendance_status RENAME VALUE 'old_value' TO 'new_value';
```

Adding or removing native enum values has different PostgreSQL semantics. Confirm the deployed PostgreSQL version and write a forward migration appropriate to that operation instead of rebuilding a type casually.

### Required Application Updates

In the same change, search for both the stored value and its user-facing label, then update:

- backend request schemas and typed service mappings.
- frontend unions, options, filters, and labels.
- API and UI tests.
- deterministic seed scripts and fixtures.
- integration documentation when the value crosses an external boundary.

Run the migration against a fresh test database, regenerate `backend/src/common/types/database.ts`, run affected backend and frontend tests, and query the database to confirm the old value no longer exists.

## Record Audited Changes

Database triggers record every row change on data tables, so data and history commit together and no service writes its own audit. Each transaction opened by the [data service](services.md#write-audit-columns) gets one `audit_log` row: its own `id`, the `operation` name, the `transaction_id`, a `changes` array with one `{ table, old, new }` entry per changed row in write order, and `created_by` and `created_at` for who ran it and when. Data tables keep only their immutable creation columns (`created_by`, `created_at`), while every subsequent edit or deletion is captured in `audit_log`. Authentication events use the [auth log](auth.md#record-auth-events).

| Change | `old` | `new` |
|---|---|---|
| Insert | null | Inserted row |
| Update, including soft removal | Previous row | Saved row |
| Delete | Previous row | null |

- `old` and `new` hold the table's own business and key column values under their snake_case names, without `created_by` or `created_at`. Link tables keep their composite keys inside `old` and `new` without needing a surrogate `id` column. Updates that change no business value are not recorded.
- Rows changed by foreign-key actions, such as a cascaded delete, are recorded in the transaction that caused them.
- The triggers stamp `created_by` and `created_at` on insert and keep them unchanged on update. They reject a write to a data table made outside the data service's `transaction()`.
- Keep secrets and high-churn bookkeeping out of the audit by naming those columns when attaching the triggers, as `user_credentials` does for its password hash and login counters: `SELECT enable_audit('public.user_credentials', ARRAY['password_hash', 'last_login', 'failed_login_attempts', 'locked_until']);`.
- The migration runner tags its sessions with the operation `migration`, so data migrations pass the triggers. Scripts that write outside the app set their own operation with `set_config('app.audit_operation', ...)`, as the [admin seed](../../backend/db/scripts/seed-admin.ts) does.
- `idx_audit_log_changes` (`GIN` `jsonb_path_ops`) indexes every nested key-value path inside `changes`. Find a record's history by containment (`changes @> '[{"table": "schools", "new": {"id": "<id>"}}]' OR changes @> '[{"table": "schools", "old": {"id": "<id>"}}]'`) or JSONPath (`changes @? '$[*] ? (@.table == "schools" && (@.old.id == $id || @.new.id == $id))'`).
- Rows with the operation `legacy` hold history converted from the earlier per-row audit. Their entries keep that format's camelCase field names and the table names of the time.

### Scaffold an Audited Mutation

Use the [audit scaffold](../../scripts/scaffold/backend/audit/README.md) for a mutation. See the [full-save flow](services.md#save-a-full-record) for service ownership.
