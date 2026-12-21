# 1. Change the Database

Change persistence through forward-only SQL migrations. The database enforces the
record's contract; services and routes rely on it.

## Design the Persistence Contract

- Encode current invariants with foreign keys, unique and check constraints,
  required columns, indexes, and deliberate deletion behavior.
- Model current cardinality directly. A required single owner belongs on the
  parent as a non-null foreign key; use a relationship table only when zero/many
  relationships, independent relationship metadata, or relationship history is
  part of the current contract. A uniqueness constraint on a child row enforces
  at most one, not exactly one.
- Do not weaken current constraints for a hypothetical future workflow. Model a
  materially different backlog, draft, or unassigned lifecycle only when that
  workflow is approved.
- Choose cascade, restrict, set-null, archive, or soft-delete behavior from the
  product's historical-record contract rather than convenience. Cascade only when
  dependent history may be removed.
- Follow [Dates and Times](../coding-standards/date-and-time.md) for date and time
  columns. Enforce Session date bounds, same-day time ordering, and whole-minute
  Session and program default times with database checks as well as request
  validation.

## Create a Migration

1. Add structural SQL under `backend/db/schema/migrations/` or seed and backfill
   SQL under `backend/db/data/migrations/`, named `YYYY-MM-DD_#_description.sql`:
   the date written, an integer starting at 1 for that date, and a short
   snake_case description. Filenames must be unique across both folders; all
   files run in one lexicographic order.
2. Encode the contract, following [Create a Data Table](#create-a-data-table)
   for new tables.
3. Update seeds and fixtures for required fields and relationships.
4. [Apply the migration](#apply-local-migrations), which regenerates the
   database types.
5. Verify status and checksums, exercise the migration on a fresh test database,
   and query important constraints or migrated values directly.

## Create a Data Table

Every new data table, including link tables:

- Defines `id` first when it uses a UUID primary key; `base_table` does not
  include it.
- Adds `LIKE base_table INCLUDING ALL` after its business columns, for the
  creation audit columns `created_by` and `created_at` and their defaults. Do not
  redefine them, and do not add `updated_by` or `updated_at`; edits live in
  `audit_log`.
- Attaches the [audit triggers](#record-audited-changes) in the same migration.

```sql
CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  LIKE base_table INCLUDING ALL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_posts_user_id ON posts(user_id);

SELECT enable_audit('public.posts');
```

Only system, log, and UI-preference tables, such as tokens, auth codes,
`user_preferences`, `audit_log`, and `auth_log`, omit the triggers; `audit_log`
carries `created_by` and `created_at`, and `user_preferences` keeps only
`created_at`. The [data service test](../../backend/src/common/services/dataService.test.ts)
lists them and fails for any other table without the triggers.

## Keep Column Order

Store a data table's columns in its record order:

1. `id`, or the natural composite key columns on link tables.
2. Business columns in the order its frontend table displays them, then the
   remaining form fields in form order.
3. Lifecycle and relationship columns the record does not display.
4. The creation audit columns, `created_by` and `created_at`.

PostgreSQL appends `ADD COLUMN` after the audit columns. When a migration adds a
business column to an existing table, rebuild the table in the same migration:
copy it into a reordered definition, then restore every constraint, index,
trigger, comment, and foreign key under its original name. Compare
`pg_dump --schema-only` before and after; only the intended columns should
differ. `users` is exempt, because its many incoming foreign keys make a rebuild
costlier than its `role_id` position.

Row types and `SELECT`/`RETURNING` projections follow stored order
([SQL projections](03-services.md#organize-sql-projections)). The generated
`backend/src/common/types/database.ts` stays alphabetical; do not reorder it.

## Rename an Enumerated Value

An enumerated field has one contract spread across the database constraint,
backend validation and labels, frontend types and options, tests, and seeds.
Change them together; changing only the displayed label leaves an obsolete value
in the API and database. Do not support both spellings to avoid migrating data.

Most finite-value fields use `TEXT` plus a named `CHECK` constraint. Rename a value
in one forward migration by dropping the constraint, migrating stored rows, and
recreating the complete constraint. Take the actual constraint name from the
defining migration or the PostgreSQL catalog.

```sql
ALTER TABLE time_entries DROP CONSTRAINT time_entries_category_check;

UPDATE time_entries
SET category = 'outreach'
WHERE category = 'promotion';

ALTER TABLE time_entries
  ADD CONSTRAINT time_entries_category_check
  CHECK (category IN ('session', 'planning_prep', 'outreach'));
```

A native PostgreSQL enum renames a value with
`ALTER TYPE attendance_status RENAME VALUE 'old_value' TO 'new_value';`, which
updates existing rows. Adding or removing native enum values has different
semantics; confirm the deployed PostgreSQL version and write the matching forward
migration.

In the same change, search for both the stored value and its label, then update:

- backend request schemas and typed service mappings.
- frontend unions, options, filters, and labels.
- API and UI tests.
- deterministic seed scripts and fixtures.
- integration documentation when the value crosses an external boundary.

Run the migration against a fresh test database, run the affected backend and
frontend tests, and query the database to confirm the old value is gone.

## Apply Local Migrations

Starting the `backend` container runs `npm run db:migrate` before the server
listens. To apply pending migrations to a running local database, run from the
project root:

```bash
docker compose exec backend npm run db:migrate
```

`db:migrate` regenerates `backend/src/common/types/database.ts`. If generation
fails after the migration succeeds, run `docker compose exec backend npm run db:types`.

Check migration state without applying it:

```bash
docker compose exec backend npm run db:migrate -- --dry-run
```

Add `--check` for a nonzero exit when work is pending. `db:status` is an alias
for the dry run.

## Keep Migration History Immutable

Once a migration is committed or applied to a shared environment, never edit or
rename it; add a forward migration instead. The
[reset migrations workflow](../local-development/workflows/reset-migrations.md) is the only
way to retire applied history. Keep independently shippable concerns in separate
migrations.

An uncommitted migration used only in confirmed-disposable local databases may be
folded before shipping:

1. Write the final migration from the last committed schema to the intended result.
2. Reset every affected database so its checksums and generated types match. To
   keep local data instead, verify the old draft checksums, apply the equivalent
   changes, and reconcile the draft ledger rows in the same transaction, then run
   `db:migrate -- --dry-run --check` against that database.
3. Replay the final migration on a fresh database with representative old values
   and compare the result.

The runner applies each file and its ledger record in one transaction, holds an
advisory lock against parallel runs, and rejects changed or missing applied files
by checksum. [update-schemas.ts](../../backend/db/scripts/update-schemas.ts) owns
the runner. The runner, the reset workflow, and the migration history check share
one [migration catalog](../../backend/db/scripts/helpers/read-migrations.ts) for
file discovery, safe paths, baseline validation, and ordering; keep those rules
there so no maintenance command accepts a different history.

## Record Audited Changes

Database triggers record every row change on data tables, so data and history
commit together and no service writes its own audit. Each transaction opened by
the [data service](03-services.md#run-writes-in-a-transaction) gets one
`audit_log` row: its own `id`, the `transaction_id`, a `changes` array with one
`{ table, old, new }` entry per changed row in write order, and `created_by` and
`created_at` for who ran it and when. Authentication events use the
[auth log](02-access.md#record-auth-events) instead.

| Change | `old` | `new` |
|---|---|---|
| Insert | null | Inserted row |
| Update, including soft removal | Previous row | Saved row |
| Delete | Previous row | null |

- `old` and `new` hold the table's business and key column values under their
  snake_case names, without `created_by` or `created_at`. Link tables keep their
  composite keys there without a surrogate `id`. Updates that change no business
  value are not recorded.
- Rows changed by foreign-key actions, such as a cascaded delete, are recorded in
  the transaction that caused them.
- The triggers stamp `created_by` and `created_at` on insert and keep them on
  update. They reject a write to a data table made outside the data service's
  `transaction()`.
- Keep secrets and high-churn bookkeeping out of the audit by naming those columns
  when attaching the triggers, as `user_credentials` does:
  `SELECT enable_audit('public.user_credentials', ARRAY['password_hash', 'last_login', 'failed_login_attempts', 'locked_until']);`.
- The migration runner sets `app.audit_writes` on its sessions, so data migrations
  pass the triggers. Scripts that write outside the app set it with
  `set_config('app.audit_writes', 'on', true)`, as the
  [admin seed](../../backend/db/scripts/seed-admin.ts) does.
- `idx_audit_log_changes` (`GIN` `jsonb_path_ops`) indexes every nested path inside
  `changes`. Find a record's history by containment
  (`changes @> '[{"table": "schools", "new": {"id": "<id>"}}]' OR changes @> '[{"table": "schools", "old": {"id": "<id>"}}]'`)
  or JSONPath (`changes @? '$[*] ? (@.table == "schools" && (@.old.id == $id || @.new.id == $id))'`).
- New snapshots keep date-only values as strings. History converted from the
  earlier per-row audit keeps that format's camelCase field names and the table
  names of the time; historical snapshots are not rewritten.
