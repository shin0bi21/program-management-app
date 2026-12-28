# Refresh Local Data

Sometimes you need real records locally, to reproduce a bug or try a change on
realistic data. You can replace your local database with a snapshot of
production, and the old one is kept so you can switch back.

This guide walks you through importing a snapshot, checking the app, and rolling
back if something goes wrong. Downloading a snapshot from the server is covered
in the private operator runbook.

## Step 1: Check the Snapshot

Snapshots are `.dump` files, kept outside the repository (for example in
`~/Desktop/my-webapp-snapshots/`). If yours has a `.sha256` file beside it,
confirm it downloaded intact:

```bash
cd "$HOME/Desktop/my-webapp-snapshots"
shasum -a 256 -c production-YYYYMMDDTHHMMSSZ-SUFFIX.dump.sha256
cd -
```

It should print `OK`. The import also runs this check for you.

## Step 2: Start the Database

From the project root, with your containers set up:

```bash
docker compose up -d db
```

Have your local `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env` handy; you'll sign
in with them afterwards.

## Step 3: Import the Snapshot

```bash
bash scripts/dev/import-server-data.sh \
  --archive "$HOME/Desktop/my-webapp-snapshots/production-YYYYMMDDTHHMMSSZ-SUFFIX.dump" \
  --apply
```

The script restores the snapshot into a fresh database, runs your migrations on
it, and only then swaps it in for your current one. Your snapshot file is never
changed or deleted.

When it prints `Local refresh complete`, **copy the `local_snapshot_backup_...`
name it shows.** That's your old database, and you'll need the name to switch
back.

:::tip[Try it first]
Use `--validate` instead of `--apply` to run the whole restore and migration
without touching your local database.
:::

## Step 4: Check the App

1. Reload <http://localhost:5173>.
2. Sign in with your local `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Open a few records you know to confirm the data is there.

Once you're happy, you can drop the old `local_snapshot_backup_...` database
whenever you no longer need it.

## If Something Goes Wrong

Find what happened, then follow that path:

- [The import failed](#the-import-failed)
- [The import finished but you want your old data back](#switch-back-to-your-old-data)

### The Import Failed

If it failed while restoring or migrating, nothing changed: your database is
still in place and the script cleaned up after itself. Fix the reported error and
run Step 3 again.

If it failed while swapping the databases, the script tries to put your old one
back and tells you whether that worked. If it couldn't, it leaves the backend
stopped. Keep the backup name it printed and sort out the database names before
starting the backend again.

### Switch Back to Your Old Data

Set `snapshot_backup` to the name you copied in Step 3, then run the whole
block. It stops the backend, renames your current database to
`<backup name>_replaced`, puts the backup back in its place, and starts the
backend again:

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

If it prints `Rollback failed`, the backend stays stopped; check which databases
exist before trying again.

:::caution[Backups live in the Docker volume]
Your old databases are stored inside the local Docker volume.
`docker compose down -v` deletes them along with everything else.
:::

## Save a Snapshot of Your Own Data

To keep a copy of your local database, export it from the project root while the
database is running:

```bash
snapshot_directory="$(mktemp -d /tmp/my-webapp-snapshots.XXXXXX)"
docker compose run -T --rm --no-deps --user "$(id -u):$(id -g)" \
  -v "$snapshot_directory:/snapshots" backend \
  npm exec -- tsx db/scripts/snapshot-server-data.ts --output /snapshots/current.dump
```

Move `current.dump` somewhere outside the repository, then delete the temporary
folder.
