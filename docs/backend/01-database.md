# 1. Change the Database

Every feature change or addition starts at the database. The database holds the
rules for each record (what is required, what must be unique, what links to
what), and the rest of the backend relies on them.

This guide walks you through creating a migration, writing your change, applying
it locally, and checking the result.

:::note[Common patterns]
This guide covers the common patterns: adding and editing tables. Your feature
may need something outside them. When it does, start from the closest pattern
here and keep its rules, and check with the team before adding a new one.
:::

## Step 1: Create a Migration File

Migrations are SQL files that run once, in filename order. Create yours in one of
two folders:

| Folder | Use it for |
|---|---|
| `backend/db/schema/migrations/` | Tables, columns, constraints, and indexes |
| `backend/db/data/migrations/` | Seed data and backfills |

Name the file `YYYY-MM-DD_#_description.sql`: today's date, a number starting at
1 for each file you add that day, and a short snake_case description. For
example:

```text
backend/db/schema/migrations/2026-12-28_1_create_posts.sql
```

## Step 2: Write the Change

Your change will either add a new table or edit an existing one. Follow the
path that matches, then continue to [Step 3](#step-3-apply-the-migration):

- [Add a Table](#add-a-table)
- [Edit a Table](#edit-a-table): add a column, or rename an allowed value

### Add a Table

Start from this template:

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

- `LIKE base_table INCLUDING ALL` adds the `created_by` and `created_at` columns.
- `enable_audit` records every change to the table (see
  [How Changes Are Audited](#how-changes-are-audited)).

Then fill in your columns:

1. **Order them the way the record reads:** `id` first, then the columns the page's
   table shows in display order, then the remaining form fields, then any status
   or relationship columns the page doesn't show.
2. **Write the rules into the table.** Mark required columns `NOT NULL`, and add
   `UNIQUE` and `CHECK` constraints for values that must be unique or limited.
3. **Link related records** with a foreign key. A record with exactly one owner
   gets a `NOT NULL` foreign key; a record that links to many others gets its own
   link table.
4. **Decide what happens on delete:** `CASCADE` removes the dependent rows,
   `RESTRICT` blocks the delete, and `SET NULL` keeps them unlinked. Pick based on
   whether the history should survive.
5. **Use the right type for dates:** `DATE` for calendar dates, `TIME` for clock
   times, and `TIMESTAMPTZ` for moments something happened.
6. **Index** the foreign keys and columns you filter by.

Once your migration file is complete, continue to Step 3.

### Edit a Table

**Add a column.** PostgreSQL adds new columns at the end, after `created_by` and
`created_at`. To keep columns in record order, rebuild the table in the same
migration:

1. Create the new table definition with the column in its place.
2. Copy the rows across and drop the old table.
3. Restore every constraint, index, trigger, and foreign key under its original
   name.
4. Compare `pg_dump --schema-only` before and after; only your new column should
   differ.

Columns added to `users` stay at the end.

**Rename an allowed value.** A field with a fixed set of values (such as a
category) is a `TEXT` column with a named `CHECK` constraint. To rename a value,
drop the check, update the rows, and add the check back:

```sql
ALTER TABLE time_entries DROP CONSTRAINT time_entries_category_check;

UPDATE time_entries
SET category = 'outreach'
WHERE category = 'promotion';

ALTER TABLE time_entries
  ADD CONSTRAINT time_entries_category_check
  CHECK (category IN ('session', 'planning_prep', 'outreach'));
```

Find the constraint's name in the migration that created it.

Once your migration file is complete, continue to Step 3.

## Step 3: Apply the Migration

With the containers running, from the project root:

```bash
docker compose exec backend npm run db:migrate
```

This runs your new file and regenerates the database types in
`backend/src/common/types/database.ts`. The backend also runs pending migrations
whenever its container starts.

Other commands you may need:

| Command | Does |
|---|---|
| `npm run db:status` | Lists migrations that haven't run yet |
| `npm run db:types` | Regenerates the database types without migrating |

## Step 4: Check the Result

1. Update seed data and test fixtures for any new required columns.
2. Run the migration against a fresh test database.
3. Query the table to confirm the constraints and data look right.

:::caution[Applied migrations are locked]
The database stores a checksum for every migration it has run, and the backend
won't start if one of those files changes or disappears. Once a migration has
been committed or run on a shared database, make further changes in a new
migration. A migration you haven't committed and only ran locally can still be
edited: reset your local database and run it again.
:::

## How Changes Are Audited

You don't write audit code. Every save goes through the data service's
`transaction()`, and the database records it in `audit_log`: who made the change,
when, and a before-and-after snapshot of each row.

| Change | `old` | `new` |
|---|---|---|
| Insert | null | Inserted row |
| Update | Previous row | Saved row |
| Delete | Previous row | null |

To keep a sensitive or frequently changing column out of the snapshots, list it
when enabling the audit:

```sql
SELECT enable_audit('public.user_credentials', ARRAY['password_hash', 'last_login']);
```

To look up a record's history:

```sql
SELECT * FROM audit_log
WHERE changes @> '[{"table": "schools", "new": {"id": "<id>"}}]';
```

:::caution[Writes outside the data service fail]
The database rejects changes to audited tables made outside `transaction()`. A
script that writes directly must run `set_config('app.audit_writes', 'on', true)`
first, as `backend/db/scripts/seed-admin.ts` does. Migrations handle this for you.
:::
