# Reset Migrations

Resetting migrations collapses accumulated schema and data migration files into
fresh `schema/init.sql` and `data/init.sql` files built from the current SQL
catalog. Existing databases whose migration history matches the retired set
adopt the new baseline automatically on their next `db:migrate` — no manual
server intervention or database rebuild is required.

## Prerequisite: Deploy Before Collapsing

Only collapse migrations that have **already been applied to production**.
Because `db:migrate` replaces the ledger only when a database's
`public.schema_migrations` matches every retired file in `baseline.json.replaces`,
collapsing an unapplied migration would leave production without the SQL it
needs to reach the new baseline.

## Collapse Migrations Locally

Requires local Docker with the `backend` and `db` containers running. From the
repository root (run `--help` for all options):

```bash
bash scripts/dev/reset-migrations.sh
```

Or inside the backend container directly:

```bash
docker compose exec backend npm run db:reset-migrations
```

The script never stops, freezes, or modifies your running application database.
Instead, it:

1. Builds a disposable temporary database (`collapse_build_*`) from `template0`
   by replaying the current `init.sql` and incremental migration files in order.
2. Dumps `--schema-only` into `backend/db/schema/init.sql` and dumps the
   fresh-install lookup tables (`user_roles`, `user_permissions`,
   `user_role_has_permissions`) plus the Operations program seed block into
   `backend/db/data/init.sql`.
3. Replays the new `init.sql` files onto a second disposable database
   (`collapse_verify_*`) and verifies both the normalized schema and seed row
   contents match identically.
4. Writes `backend/db/baseline.json` with the retired `{ version, checksum }`
   `replaces` list, removes the retired incremental `.sql` files from
   `schema/migrations/` and `data/migrations/`, and drops both temporary
   databases in `finally`.

Output layout:

```text
backend/db/
  baseline.json
  schema/
    init.sql
    migrations/
  data/
    init.sql
    migrations/
```

## How Existing Databases Adopt the New Baseline

Every database — local dev, local test (`npm run db:migrate:test`), and
production during a normal deployment — adopts the collapsed baseline
automatically on its next `db:migrate`:

- `update-schemas.ts` checks `public.schema_migrations` against the current
  files on disk.
- If the applied rows no longer exist on disk **and** match
  `backend/db/baseline.json`'s `replaces` list 1-for-1 (exact same versions and
  checksums), `update-schemas.ts` swaps `public.schema_migrations` in a single
  transaction to `schema/init.sql` and `data/init.sql` (using their on-disk
  checksums), then continues applying any newer migrations added after the
  collapse.
- If any retired migration is missing or has a different checksum, `db:migrate`
  refuses and aborts with drift errors.

During production deployment, `scripts/deploy/07-database-migrations.sh` takes
its normal pre-migration snapshot, runs `--dry-run` (which reports the pending
baseline adoption with 0 drift errors), runs `update-schemas.js` to adopt the
ledger and apply any newer increments, and re-verifies status afterward.

## Subsequent Changes

Add new [schema or data migrations](../../backend/database.md#create-a-migration)
as usual. The CI immutability check in `scripts/patterns/run-pattern-checks.ts`
uses `baseline.json.replaces` to allow retiring only checksum-verified files
during a collapse PR while rejecting accidental edits or deletions. Include
retirement of any tests that execute only covered historical migrations in the
reviewed change; do not retain retired SQL as test fixtures.
