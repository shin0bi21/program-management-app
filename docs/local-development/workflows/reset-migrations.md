# Reset Migrations

Every database change adds a migration file, and over time they pile up. A reset
folds them all into two starting files, `schema/init.sql` and `data/init.sql`,
that build the same database in one go. Existing databases, production included,
switch over on their own the next time they migrate.

This guide walks you through checking it's safe, running the reset, and shipping
it.

## Step 1: Confirm Production Is Caught Up

:::danger[Only reset what production has already run]
A database switches to the new starting files only when it has run every
migration being folded in. If production hasn't run one of them yet, it can't
catch up, because that file is gone. Deploy first, then reset.
:::

Check that the latest production deployment includes every file in
`backend/db/schema/migrations/` and `backend/db/data/migrations/`.

## Step 2: Run the Reset

With the `backend` and `db` containers running, from the project root:

```bash
bash scripts/dev/reset-migrations.sh
```

Your working database isn't touched. The script builds the result in throwaway
databases:

1. It replays the current starting files and every migration into a temporary
   database.
2. It writes that database's structure to `schema/init.sql`, and its required
   seed rows (roles, permissions, program categories, and the Operations program
   with its category links) to `data/init.sql`.
3. It builds a second database from just the new files and checks it matches the
   first exactly.
4. It records the folded-in migrations and their checksums in
   `backend/db/baseline.json`, deletes those migration files, and drops both
   temporary databases.

## Step 3: Review the Changes

You should see:

```text
backend/db/
  baseline.json       updated: lists the migrations that were folded in
  schema/
    init.sql          rewritten
    migrations/       emptied
  data/
    init.sql          rewritten
    migrations/       emptied
```

Delete any tests that only exercised the removed migrations in the same change.

## Step 4: Ship It

Open a pull request as usual. CI normally rejects deleted migrations, but allows
these because `baseline.json` lists each one with its checksum.

After it merges, add new migrations as usual. Each database switches over the
next time it runs `db:migrate`:

- **It has run every folded-in migration:** its migration history is replaced
  with the two starting files, then any newer migrations run.
- **It's missing one, or one doesn't match:** `db:migrate` stops with an error,
  and nothing changes.
