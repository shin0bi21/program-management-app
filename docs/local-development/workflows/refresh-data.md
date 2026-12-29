# Refresh Local Data

Sometimes you need real records locally, to reproduce a bug or try a change on
realistic data. You can replace your local database with a snapshot of
production. The import deletes your old local database once the new one works.

This guide walks you through the import and checking the app. If you have SSH
access to the server, the import downloads the snapshot for you. Otherwise, ask
for a snapshot folder and import that.

:::caution[Keep anything you need first]
If your local database has data you want to keep,
[save a snapshot of it](#save-a-snapshot-of-your-own-data) before you import. You
can import that snapshot later to get it back.
:::

## Step 1: Start the Database

From the project root, with your containers set up:

```bash
docker compose up -d db
```

Check that `.env` sets `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`, and
`ADMIN_LAST_NAME`. You'll sign in with that email and password afterwards.

## Step 2: Import the Data

To download from production and import in one go, use your SSH alias for the
server:

```bash
bash scripts/dev/import-server-data.sh --host SSH_ALIAS --apply
```

The downloaded copy is deleted when the import ends. To import a snapshot folder
you already have, pass the folder instead; it is never changed or deleted:

```bash
bash scripts/dev/import-server-data.sh \
  --snapshot "$HOME/Desktop/my-webapp-snapshots/production-YYYYMMDDTHHMMSSZ" \
  --apply
```

Either way, the script restores the snapshot into a fresh database, runs your
migrations on it, and only then swaps it in for your current one.

When it prints `Local refresh complete`, the backend is healthy on the new data
and your old database has been deleted.

:::tip[Try it first]
Use `--validate` instead of `--apply` to run the whole restore and migration
without touching your local database.
:::

## Step 3: Check the App

1. Reload <http://localhost:5173>.
2. Sign in with your local `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Open a few records you know to confirm the data is there.

## If the Import Fails

If it failed while restoring or migrating, nothing changed: your database is
still in place and the script cleaned up after itself. Fix the reported error and
run Step 2 again.

If it failed while swapping the databases, the script tries to put your old one
back. If it couldn't, it leaves the backend stopped and prints the names of the
databases it kept. Sort those out before starting the backend again.

## Keep a Production Snapshot

To keep a snapshot instead of importing it straight away, download it to a folder
outside the repository:

```bash
mkdir -p "$HOME/Desktop/my-webapp-snapshots"
bash scripts/dev/download-server-data.sh \
  --host SSH_ALIAS \
  --destination "$HOME/Desktop/my-webapp-snapshots"
```

Each snapshot is a folder holding the database as `database.dump`, with a
checksum the import verifies. If you have an older snapshot saved as a single
`.dump` file, put it in a folder of its own and rename it to `database.dump`.

## Save a Snapshot of Your Own Data

To keep a copy of your local database, export it from the project root while the
database is running:

```bash
(
  umask 077
  snapshot="$HOME/Desktop/my-webapp-snapshots/local-$(date +%Y%m%dT%H%M%S)"
  mkdir -p "$snapshot"
  docker compose exec -T db sh -c '
    exec pg_dump --format=custom --no-owner --no-acl --no-tablespaces \
      --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"
  ' > "$snapshot/database.dump" && echo "Saved $snapshot"
)
```

When it prints `Saved`, you can import that folder with Step 2.
