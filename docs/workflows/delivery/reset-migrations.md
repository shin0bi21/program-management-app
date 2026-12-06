# Reset Migrations

Resetting migrations replaces accumulated schema and data migrations with a
fresh init exported from the current PostgreSQL state. It preserves existing
records and uses a replacement database, retaining the original database for
recovery. This is an explicit maintenance operation, separate from ordinary
migrations and deployment.

## Generate and Apply Locally

Requires Bash, Docker, a running local backend/database, and enough free disk
space for two temporary databases, a retained original database, and dump files.
Apply all pending migrations first. The workflow refuses pending files, modified
checksums, or a ledger that does not exactly match the source files.

From the repository root (run `--help` for all options):

```bash
bash scripts/dev/reset-migrations.sh --environment local --apply
```

This pauses the backend, prevents new database connections, terminates existing
sessions, and clones the frozen database for export. Other database clients will
be disconnected. Do not run deployments, migrations, or other database maintenance
concurrently. A repository lock prevents two reset commands from overlapping.
In both environments the wrapper checks the read-only replacement with a
temporary backend. At startup it tags the backend service's current image under
a tag owned by the run and removes the tag on exit; a tag resolves on every
Docker image store, where a bare image ID does not. The probe publishes no
ports and does not take the regular backend's network alias. The regular
backend restarts after the verified replacement can accept writes.

The command exports the complete current schema, a full recovery archive, and a
data-only snapshot excluding the old `public.schema_migrations` rows. It creates:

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

`baseline.json.seedTables` identifies tables whose current rows become the
fresh-install data init: roles, permissions, and role-permission mappings.
Subsequent resets reuse this list. The worker also carries forward the most
recent complete fresh-install seed section in migration order, headed
“Seed required application records from tables that also hold business data.”
That section seeds the Operations program without exporting program records.
The worker validates the baseline before changing the database. Business
records and credentials belong only in the private snapshot. Admin creation
remains `npm run seed:admin`.

After success, review the generated files and check important application flows.
The command prints a retained backup database and recovery directory; it does
not commit or deploy the generated files.

## Failures and Recovery

A restore, validation, or provisional health failure attempts to restore the original
database name and migration files, then restarts and checks the original backend.
If rollback fails, the backend is stopped and databases are retained for manual
recovery. Do not restart until database names and file state have been inspected.

The worker records its irreversible commit decision before enabling writes. If
activation fails after that decision, automatic rollback is refused. Keep the
backend stopped and retry the worker's `commit` phase with the same retained
recovery directory, environment and migration-file mounts. Once commit succeeds,
run `cleanup`, then start and health-check the backend. Starting a new reset
does not resume the interrupted operation.

Successful runs print the retained `reset_backup_*` database name and private
temporary recovery directory. The directory contains `recovery.dump`, generated
SQL, `state.json` with database names and phase, and previous migration files.
It contains sensitive data; keep it outside Git and remove it deliberately after verification.
Temporary directories may be cleared by the operating system, so copy the archive
to an approved private backup destination if longer retention is needed.

The retained original database has connections disabled. The temporary capture
and test databases are removed after normal completion or successful rollback.
Hard termination or host failure can interrupt automatic cleanup. In that case,
use the printed recovery directory/database names and inspect the repository's
`.deploy-state/reset-migrations.lock` before removing a stale lock. Keep the
backend stopped during manual recovery. A started backend after final cutover can
accept new writes; reverting later requires accounting for those writes.

## Reuse the Reviewed Baseline on Another Environment

Generate a baseline once from the chosen current-state source, review it, and
reuse those exact artifacts elsewhere. The source can be local or production:
`--environment production --apply` generates from the live server's current
state, rebuilds there, and updates that server checkout's baseline files. Preserve
and transfer those artifacts through the usual review/shipping workflow before
another release; generation does not commit or deploy them.

Before reusing a new baseline on production, stage the reviewed checkout and
baseline on the server after all migrations from the pre-reset release have been
applied, then build the backend image containing the worker:

```bash
docker compose -f docker-compose.prod.yml build backend
```

This build does not run migrations or replace the existing backend container,
which keeps serving until the reset pauses it. The maintenance worker and the
temporary health-check backend both use the newly built image. Bootstrap the worker
with the build command above because ordinary deployment rejects the retired
history until the explicit reset succeeds.

With the worker image built and the reviewed baseline files present, reuse is:

```bash
bash scripts/dev/reset-migrations.sh --environment production --reuse-baseline --apply
```

Run this on the server repository checkout with Docker available. It explicitly
uses `docker-compose.prod.yml`; there is no SSH or production mutation from the
local command. The source ledger must exactly match `baseline.json.replaces`,
and schema or constraint drift is rejected before switching databases.
Local reuse uses `--environment local --reuse-baseline --apply`.

Reuse preserves that environment's complete data, including its own seed IDs and
credentials; the fresh-install seed init is not loaded. Reuse does not modify
repository files and requires no later migration files beside the baseline.

Coordinate this as a release prerequisite: an existing database must be rebuilt
with `--reuse-baseline` before the ordinary runner sees the retired history.
The normal runner deliberately rejects missing applied files; a normal deployment
never adopts or resets migration history automatically. Follow the separately
authorized deployment procedure in the privately maintained production runbooks for the release and resolve any
server working-tree changes before deployment.

## Subsequent Changes

Add new [schema or data migrations](../../backend/database.md#create-a-migration).
For a later reset, repeat this process with both streams together. Include
retirement of tests that execute only covered historical migrations in the
reviewed change; do not retain retired SQL as test fixtures.
