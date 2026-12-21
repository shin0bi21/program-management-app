# Refresh Local Data

Use this guide to import a local PostgreSQL archive (`.dump`), verify the
refreshed app, recover from failures, verify checksums, and export a local
snapshot. Commands that download live data over SSH live in the private operator
runbook.

## Setup

1. Complete [Start the Containers](../setup/04-containers.md).
   Keep your local `ADMIN_EMAIL` and `ADMIN_PASSWORD` available for verification.
2. Start the local database:

   ```bash
   docker compose up -d db
   ```

## Execution

If the command fails, stop and follow [Recovery](#recovery).

### Import a Local Archive

Replace your local development data from a `.dump` archive saved outside the
repository (if a sibling `.sha256` file exists, its checksum is verified
automatically):

```bash
bash scripts/dev/import-server-data.sh \
  --archive "$HOME/Desktop/my-webapp-snapshots/production-YYYYMMDDTHHMMSSZ-SUFFIX.dump" \
  --apply
```

Pass `--validate` instead of `--apply` to test the full restore and migration
without replacing your local database (run `--help` for all options). The source
archive is never deleted.

Wait for `Local refresh complete`. Save the printed `local_snapshot_backup_*`
name; it identifies your previous local database for rollback.

## Verify the Refreshed App

1. Reload <http://localhost:5173>.
2. Sign in with your local `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Check a few known records to confirm the refreshed data is available.
4. Keep the retained `local_snapshot_backup_*` database until these checks pass.
   Remove older backups deliberately using PostgreSQL tools when you no longer
   need rollback.

## Recovery

### Check the Failure

A restore, migration, or authentication-preparation failure happens before the
database switch. The original development database stays in place, and the
staging database and temporary `.env` backup are cleaned up. The source archive
is left untouched.

A failed switch attempts to return the original database to its normal name.
The script reports whether recovery succeeded and leaves the backend stopped
when it cannot safely restore service. Preserve the printed backup name and
resolve the reported failure before starting the backend manually. A health
failure must be investigated; a successful rename alone does not prove the app
is usable.

### Restore a Retained Backup

To restore a retained backup after a successful refresh, first replace the
placeholder below with the exact backup database name printed by the script.
This stops the backend and preserves the current database under a separate name:

```bash
snapshot_backup='local_snapshot_backup_REPLACE_WITH_PRINTED_NAME'

if docker compose stop backend &&
  docker compose exec -T db sh -c '
  exec psql -X --set=ON_ERROR_STOP=1 --username="$POSTGRES_USER" --dbname=postgres \
    --set=target="$POSTGRES_DB" --set=backup="$1" --set=displaced="${1}_replaced"
' sh "$snapshot_backup" <<'SQL'
-- Fail before renaming anything if the backup does not exist.
SELECT 1 / count(*) FROM pg_database WHERE datname = :'backup';

SELECT format('ALTER DATABASE %I ALLOW_CONNECTIONS false', :'target') \gexec
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = :'target'
  AND pid <> pg_backend_pid();

SELECT format('ALTER DATABASE %I RENAME TO %I', :'target', :'displaced') \gexec
SELECT format('ALTER DATABASE %I RENAME TO %I', :'backup', :'target') \gexec

SELECT format('ALTER DATABASE %I ALLOW_CONNECTIONS true', :'target') \gexec
SQL
then
  docker compose up -d --no-deps --force-recreate backend
else
  printf 'Rollback failed; keep the backend stopped and inspect database names.\n' >&2
fi
```

Use this recipe only when both the normal development database and the printed
backup exist. If automatic recovery reported a partial switch, inspect the
reported names first. If a SQL command fails, keep the backend stopped and
resolve the names before continuing to the restart command.

Rollback databases stay inside the local Docker volume (separate from downloaded
snapshots). Do not use `docker compose down -v` while you still need a backup.

## Other Snapshot Operations

Run these commands from the repository root; return there after verifying a
downloaded archive.

### Verify a Downloaded Archive

Replace the filename below with the sibling `.sha256` file beside the archive:

```bash
cd "$HOME/Desktop/my-webapp-snapshots"
shasum -a 256 -c production-YYYYMMDDTHHMMSSZ-SUFFIX.dump.sha256
```

The archive should report `OK`. Return to the project root before running
another project command.

### Export a Local Snapshot

From the project root, with the local database running, mount a private host directory into a
one-off container so the archive survives its removal:

```bash
snapshot_directory="$(mktemp -d /tmp/my-webapp-snapshots.XXXXXX)"
docker compose run -T --rm --no-deps --user "$(id -u):$(id -g)" \
  -v "$snapshot_directory:/snapshots" backend \
  npm exec -- tsx db/scripts/snapshot-server-data.ts --output /snapshots/current.dump
```

Remove `$snapshot_directory` after moving or verifying the exported dump.
