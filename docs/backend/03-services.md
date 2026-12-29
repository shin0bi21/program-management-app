# 3. Write the Service

The service is where the feature's work happens: it reads and writes the
database, applies business rules, and keeps each save safe from conflicting
edits.

This guide walks you through building the row query, adding each operation, and
checking the write rules. The scaffold already created a service file with stubs
that throw until built; each stub names the Tasks service to copy from.

## Step 1: Build the Row Query

Start with one query that returns a complete record, `get<Domain>Rows(...)`.
Every other operation reuses it: the table, the calendar, a single-record read,
and the response after a save.

```ts
return query<Task[]>`
  SELECT
    task.id,
    task.title,
    task.status,

    ${statusLabel} AS status_label
  FROM tasks task
  WHERE ${appliedFilters}
  ORDER BY task.due_on
`;
```

1. **Put each clause on its own line**, as above.
2. **List columns by table**, in the same order as the table's columns, with
   computed fields last and a blank line between tables.
3. **Limit rows to what the user may see** with the scope helpers from
   `common/policies/` (`programAccessScope`, `staffReadScope`).
4. **Share it** from the feature's `common/services/` when more than one
   capability (table, calendar, dashboard) uses it.

## Step 2: Add the Operations

Add each operation your feature needs, then continue to
[Step 3](#step-3-check-the-write-rules):

- [Read a List](#read-a-list)
- [Save a Record](#save-a-record)
- [Change One Part of a Record](#change-one-part-of-a-record)
- [Delete a Record](#delete-a-record)

### Read a List

1. Write `build<Domain>Filters(filterValues)`. It turns the page's filter
   selections into a `filters` array, with one plain `if` per filter.
2. Combine them as `appliedFilters` in the row query's `WHERE`.
3. For a paginated table, pass the query to `cursorPagination.ts` with the sort
   keys from the contract. Calendars and dropdowns read the whole list.

### Save a Record

One form saves through one function, `set<Domain>(input, user, id?)`. Without an
`id` it creates the record; with one, it replaces the record's editable fields.
Print the outline:

```bash
npm run --silent scaffold:backend -- mutation save <table>
```

A save runs these steps. The outline covers all but step 3, using the helpers in
`common/services/dataService.ts`:

| Step | Helper |
|---|---|
| 1. Open the audited transaction | `transaction(user.userId, ..., <DOMAIN>_CONSTRAINTS)` |
| 2. On update, lock the row and confirm the user may change it | `lockRow(trx, table, id, read, notFound)` |
| 3. [Check new choices](02-permissions-and-policies.md#3-check-new-choices) of program or staff member | `assertProgramChoice(...)`, `assertStaffChoice(...)` |
| 4. Insert or update | `setRow(trx, table, values, id?)` |
| 5. Read the saved row back with the row query | `validateRow(rows, table)` |

Values that are only set when creating, such as a starting status, are added
before step 4:

```ts
const values = id ? editable : { ...editable, status: 'open' };
```

### Change One Part of a Record

When one field has its own rules, such as a status that can only move forward,
give it its own function, `set<Domain><Change>(id, input, user)`. Print the
outline with `mutation update <table>`. It locks the row, checks the change
against the saved value, and updates only that field.

### Delete a Record

Print the outline with `mutation delete <table>`. It locks the row, which also
confirms the user may delete it, then deletes it inside `transaction()`.

## Step 3: Check the Write Rules

Before moving on, check every write against these rules:

1. **It runs inside `transaction()`.** Pass the signed-in user, the account owner
   for self-service changes, or `null` for public forms.
2. **Nested calls share the transaction.** Inside `transaction()`, use `trx` for
   queries and pass it to any helper you call. Helpers that only read take
   `query: QuerySql = sql`.
3. **The SQL is parameterized.** Values go in `${...}` placeholders.
4. **The database enforces relationships and uniqueness.** Scope the write itself
   (`DELETE ... WHERE id = ${id} AND lead_id = ${leadId}`), and name constraint
   messages in the service's `<DOMAIN>_CONSTRAINTS` map.
5. **Emails, external APIs, and file rendering run after the commit**, outside
   `transaction()`.

```ts
await transaction(credential.userId, trx => trx`
  UPDATE user_credentials SET last_login = NOW() WHERE user_id = ${credential.userId}
`);
```

## Step 4: Arrange the File

Order the exported functions **get → set → single-part changes → delete**, with
private helpers below them. Inside a long function, mark each meaningful step
with a short numbered comment (`// 1. Check the selected programs.`).

Reports follow the same layout: a service loads the data, and a renderer in the
same `services/` folder turns it into the file.
