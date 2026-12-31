# 2. Add the Table

The table shows the feature's records one page at a time, in the order the server
sorts them.

## What It Owns

- Loading its rows with the page's filters and sort order
- Its columns
- The actions menu on each row

It leaves the filters, saved column settings, selected record, and saves to the
page. The shared `Table` handles paging, sorting controls, column sizing, and
messages.

## Set Up

1. Create the table:

   ```bash
   npm run scaffold:frontend -- table frontend/src/pages/Admin/Budgets/components BudgetTable
   ```

2. Add the files it uses:

   | File | Does |
   |---|---|
   | `api/<domain>Table.api.ts` | Requests one page of rows |
   | `hooks/use<Domain>TableData.ts` | Loads the rows with `useInfiniteListQuery` |
   | `hooks/use<Domain>Table.tsx` | Defines the columns |
   | `<Domain>ActionsMenu.tsx` | Lists a row's actions |

3. Take the same props as every other table, as in
   [TaskTable.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/TaskTable.tsx):
   `queryKey`, `canWrite`, `actions`, `filters`, `preferences`, `selection`, and
   `ready`.

Two things in the data hook are easy to miss:

- **Changing a filter or the sort order should load a new list,** so put both in the
  query key.
- **An edit can leave a row out of order,** such as after a rename. The table offers a
  refresh when that happens. To notice it, it needs `ordering` to return the same
  value the server sorts by, such as the name in lower case.

## Lifecycle

1. **Load.** Once `ready`, the table requests its first page with the filters and
   sort order.
2. **Select.** Clicking a row passes its record to the page, and the table marks
   the selected row.
3. **Show values.** Each column formats its value. Labels come from the row, such
   as `categoryLabel`.
4. **Read-only.** Without `canWrite` there's no actions column, and a row whose
   `writable` is false has no menu.
5. **Row actions.** Each menu item calls the page's action with that row's record.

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
