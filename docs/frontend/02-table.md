# 2. Add the Table

The table shows the feature's records one page at a time, in the order the server
sorts them.

## Scaffold

```bash
npm run scaffold:frontend -- table frontend/src/pages/Admin/Budgets/components BudgetTable
```

This creates the table, its test files, and the files it uses:

| File | Does |
|---|---|
| `api/<domain>Table.api.ts` | Requests one page of rows |
| `hooks/use<Domain>TableData.ts` | Loads the rows with `useInfiniteListQuery` |
| `hooks/use<Domain>Table.tsx` | Defines the columns |
| `<Domain>ActionsMenu.tsx` | Lists a row's actions |

## Implement

### What It Owns

- Loading its rows with the page's filters and sort order
- Its columns
- The actions menu on each row

It leaves the filters, saved column settings, selected record, and saves to the
page. The shared `Table` handles paging, sorting controls, column sizing, and
messages.

### Set Up

Take the same props as every other table, as in
[TaskTable.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/TaskTable.tsx):
`queryKey`, `canWrite`, `actions`, `filters`, `preferences`, `selection`, and
`ready`.

Two things in the data hook are easy to miss:

- **Changing a filter or the sort order should load a new list,** so put both in the
  query key.
- **An edit can leave a row out of order,** such as after a rename. The table offers a
  refresh when that happens. To notice it, it needs `ordering` to return the same
  value the server sorts by, such as the name in lower case.

### Show Dates

Every part that shows or edits dates follows these rules:

1. **Keep dates as the text the API sends**, in the query, the form, and the save.
   Format them only for display, with `frontend/src/common/utils/date.ts` and
   `time.ts`.
2. **Use `getDate()` for today**, and `Temporal.PlainDate` for date math. Don't build a
   JavaScript `Date`, which can shift the day between timezones.

### Lifecycle

1. **Load.** Once `ready`, the table requests its first page with the filters and
   sort order.
2. **Select.** Clicking a row passes its record to the page, and the table marks
   the selected row.
3. **Show values.** Each column formats its value. Labels come from the row, such
   as `categoryLabel`.
4. **Read-only.** Without `canWrite` there's no actions column, and a row whose
   `writable` is false has no menu.
5. **Row actions.** Each menu item calls the page's action with that row's record.

## Lint

- The table sits in its own folder, named as the scaffold names it.
- Labels come from the row or its reference data, never from a list in the frontend.

## Test

| Step | Test file | Check |
|---|---|---|
| Load | Table | It waits for `ready`, then sends the filters and order |
| Select | Table | The selected row is marked, and a click selects its record |
| Show values | Column hook | Only columns with their own formatting |
| Read-only | Column hook and menu | No actions |
| Row actions | Column hook and menu | Each action gets the right record |

**Examples:** [TaskTable.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/TaskTable.test.tsx),
[useTaskTable.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/hooks/useTaskTable.test.tsx),
and [TaskActionsMenu.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/TaskActionsMenu.test.tsx)
