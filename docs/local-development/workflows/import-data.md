# Import Server Data

The following guide walks you through importing server data into your local
development setup.

You'll need a snapshot that has already been downloaded and shared with you. It's
a folder containing `database.dump`, and it should stay outside the repository
because it holds real people's information. Downloading one from the server is
covered in the private production docs.

:::caution[This replaces your local database]
Once the import succeeds, your old local database is deleted. If it has anything
you want to keep, [save a copy](#save-a-copy-of-your-local-data) first.
:::

## Step 1: Start the Database

From the project root, with your containers set up:

```bash
docker compose up -d db
```

Check that `.env` sets `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`, and
`ADMIN_LAST_NAME`. You'll sign in with that email and password afterwards.

## Step 2: Import the Data

Point the import at your snapshot folder:

```bash
bash scripts/dev/import-server-data.sh \
  --snapshot "$HOME/Desktop/my-webapp-snapshots/production-YYYYMMDDTHHMMSSZ" \
  --apply
```

The script loads the snapshot into a separate database, runs your migrations on
it, and only then swaps it in for your current one. Your snapshot folder is never
changed or deleted.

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

## Save a Copy of Your Local Data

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

If you have an older snapshot saved as a single `.dump` file, put it in a folder
of its own and rename it to `database.dump` before importing it.
