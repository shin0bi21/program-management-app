# 4. Write the Service

You know who the feature serves and which policies apply. Now write the service,
where the work happens: it reads and writes the database, applies those policies
and the business rules, and keeps each save safe from conflicting edits.

## Scaffold

The `feature` command already created a service stub, which names the Tasks service to
build it like, and its test file. For each write, print an outline and paste it in:

```bash
npm run --silent scaffold:backend -- mutation save <table>
```

| Outline | Use it for |
|---|---|
| `mutation save` | Creating a record, or replacing its editable fields |
| `mutation update` | Changing one part, such as a status |
| `mutation delete` | Deleting a record |

## Implement

Build the row query, then the list, then each write. Skip any operation your
feature doesn't need.

### Step 1: Build the Row Query

Start with one query that returns a complete record, `get<Domain>Rows(...)`.
Every other operation reuses it: the table, the calendar, a single-record read,
and the response after a save.

```ts
return query<Task[]>`
  SELECT
    task.id,
    task.title,
    task.status,

    ${statusLabel} AS status_label,
    -- Write policy: decides the edit buttons, and is checked again on every save.
    ${staffWriteScope(user, query`task.staff_id`)} AS writable
  FROM tasks task
  -- Read policy: always first in the WHERE, before the filters.
  WHERE ${staffReadScope(user, query`task.staff_id`)}
    AND (${appliedFilters})
`;
```

1. **Put each clause on its own line**, as above.
2. **List columns by table**, in the same order as the table's columns, with
   computed fields last and a blank line between tables.
3. **Add your read policy** in the `WHERE`, so every list, calendar, and saved
   record goes through it.
4. **Add your write policy** as `writable` when users can see records they can't
   change. The page and the save both use it, so they always agree.
5. **Share the query** from the feature's `common/services/` when more than one
   capability (table, calendar, dashboard) uses it.

### Step 2: Read the List

1. Write `build<Domain>Filters(filterValues)`. It turns the page's filter
   selections into a `filters` array, with one plain `if` per filter.
2. Pass the combined filters to the row query as `appliedFilters`.
3. For a paginated table, pass the query to `cursorPagination.ts` with the sort
   keys from the contract. Calendars and dropdowns read the whole list.

### Step 3: Set Up the Writes

Every save, change, and delete follows these rules:

1. **Run it inside `transaction()`**, from `common/services/dataService.ts`, so it
   either saves completely or not at all, and is recorded in the audit log. Pass
   the signed-in user, the account owner for self-service changes, or `null` for
   public forms. Call the signed-in account `user`. When the function also takes
   another account's `userId`, call the signed-in one's ID `currentUserId`.
2. **Share the transaction with nested calls.** Use `trx` for queries and pass it
   to any helper you call. Helpers that only read take `query: QuerySql = sql`.
3. **Parameterize the SQL.** Values go in `${...}` placeholders. Use `CURRENT_DATE`
   and `LOCALTIME` for today and now, and do date math in SQL.
4. **Let the database enforce relationships and uniqueness.** Scope the write
   itself (`DELETE ... WHERE id = ${id} AND lead_id = ${leadId}`), and name
   constraint messages in a `<DOMAIN>_CONSTRAINTS` map at the top of the service.
5. **Send emails, call external APIs, and render files after the commit**,
   outside `transaction()`. An email can't be taken back if the save fails.

Two people can also change the same record at once. To stop one from overwriting
the other halfway through, updates and deletes start by locking the row. The lock
reads the record with the row query, then checks the write policy. A record the
user can't see is a 404; one they can see but not change is a 403:

```ts
async function lockTask(trx: TransactionSql, taskId: string, user: SessionUser) {
  const task = await lockRow(trx, TASK_TABLE, taskId, () => getTaskRows(user, trx`task.id = ${taskId}`, trx), TASK_NOT_FOUND);
  if (!task.writable) throw new ForbiddenError(TASK_FORBIDDEN);

  return task;
}
```

### Step 4: Save a Record

One form saves through one function, `set<Domain>(input, user, id?)`. Without an
`id` it creates the record; with one, it replaces the record's editable fields.
Start from the `save` outline and add your feature's own checks and values:

```ts
return transaction(user.userId, async trx => {
  // 1. On update, lock the row and confirm the user may change it.
  let previous: Task | undefined;
  if (id !== undefined) previous = await lockTask(trx, id, user);

  // 2. Choice policies: check a newly picked program or staff member.
  await assertProgramChoice(user, input.programId, previous?.programId, trx);
  await assertStaffChoice(user, input.staffId, previous?.staffId, trx);

  // 3. Save, adding values that are only set when creating.
  const row = id === undefined
    ? await insertRow(trx, TASK_TABLE, { ...input, status: 'open' })
    : await updateRow(trx, TASK_TABLE, input, id);

  // 4. Return the saved record from the row query.
  return validateRow(await getTaskRows(user, trx`task.id = ${row.id}`, trx), TASK_TABLE);
}, TASK_CONSTRAINTS);
```

Passing the previous values means only a new choice is checked, so a record can
keep its saved program and staff member.

A save returns only its own record. The page reloads any related data it shows, so
don't add other features' rows to the response. A save that only replaces
links or marks, such as enrollments or attendance, returns nothing.

### Step 5: Change One Part of a Record

When one field has its own rules, such as a status that can only move forward,
give it its own function, `set<Domain><Change>(id, input, user)`. The `update`
outline locks the row, checks the change against the saved value, and updates only
that field.

### Step 6: Delete a Record

The `delete` outline locks the row, which also confirms the user may delete it, then
deletes it.

### Step 7: Arrange the File

Order the exported functions **get → set → single-part changes → delete**, with
private helpers below them. Inside a long function, mark each meaningful step
with a short numbered comment (`// 1. Check the selected programs.`).

Reports follow the same layout: a service loads the data, and a renderer in the
same `services/` folder turns it into the file.

## Lint

- An update or delete locks its row first.
- Transactions go through `transaction()`, never `sql.begin()`.
- SQL is parameterized, never `sql.unsafe()`.
- Labels for fixed choices come from `referenceLabel()` inside the SQL.

## Test

Call the functions against the real test database, in `<name>.service.test.ts`
beside the service. Create records with the fixtures in `backend/src/common/test/`,
check the saved data and the returned record, and remove what each test created.

| Function | Check |
|---|---|
| Row query and list | Each filter, the sort order, and which records each user sees |
| Save | A create, an edit, conflicts, and boundary dates |
| Single-part change | The change, and that an edit made just before it survives |
| Delete | The record is gone, and what happens to linked records |
| Any change | A record that doesn't exist is a 404 |

When records are limited by program or owner, run each function as an
administrator, the owner, a coworker who can only read, and an unrelated user.
Check `writable` too.

The shared data service's tests already cover audit rows and rollback.

**Example:** [task.service.test.ts](../../backend/src/features/staff/tasks/common/services/task.service.test.ts)
