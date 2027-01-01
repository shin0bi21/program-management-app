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
- "+ Add" and the actions menu on each row
- Updating the screen after a save, and showing a change that failed

It leaves the filters, saved column settings, and selected record to the page, and
the form and its save to the [modal](05-modal.md). The shared `Table` handles paging,
sorting controls, column sizing, and its loading messages.

### Set Up

Take the same props as every other table, as in
[TaskTable.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/TaskTable.tsx):
`queryKey`, `filters`, `preferences`, `selection`, and `ready`.

Keep the same order inside: rows, updates after a save, add and edit, other changes,
delete, then columns. Pass "+ Add" to `Table` as `actions`.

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
4. **Read-only.** A row whose `writable` is false has no menu. When only administrators
   can edit the table, as in Programs, `canWrite` also removes "+ Add" and the actions column.
5. **Add and edit.** Both open the modal, which hands back the saved record.
6. **Other changes.** A change such as a new status saves without a modal. If it
   fails, the row stays as it was and `MessageOverlay` says so.
7. **Delete.** `ConfirmModal` asks first and shows its own failed delete.

### Update After a Save

| Update | After an add | After an edit or other change | After a delete |
|---|---|---|---|
| Table | Reload it | `replaceInfiniteListRow` | `removeInfiniteListRow` |
| Selection | No change | Pass it the saved record | Pass it the deleted ID |
| Dashboards that use the record | Reload them | Reload them | Reload them |

An add reloads the table because only the server knows where the new row belongs. An
edit uses the record the save returned, so the row keeps its place, even when its new
values no longer fit the sort order or a filter. The one exception is changing a status
from the row while filtering by status: reload the table too.

The table doesn't update the calendar. Only one of them is on screen at a time, and
each loads fresh data when it opens.

## Lint

- The table sits in its own folder, named as the scaffold names it.
- Labels come from the row or its reference data, never from a list in the frontend.

## Test

| Step | Test file | Check |
|---|---|---|
| Load | Table | It waits for `ready`, then sends the filters and order |
| Select | Table | The selected row is marked, and a click selects its record |
| Read-only | Table | No actions on a row that isn't `writable` |
| Add | Table | The table and dashboards reload |
| Edit | Table | The modal gets the record; the row, selection, and dashboards update without a reload |
| Other changes | Table | The request, what updates, and when the table reloads; a failure shows its message and changes nothing |
| Delete | Table | It asks first, then the row and selection clear; a failure keeps both |
| Show values | Column hook | Only columns with their own formatting |
| Row actions | Column hook or menu | Which actions a row offers, when that depends on the record |

For add and edit, stand in for the modal and call its `onSaved` with a saved record.

**Examples:** [TaskTable.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/TaskTable.test.tsx),
[useTaskTable.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/hooks/useTaskTable.test.tsx),
and [TaskActionsMenu.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskTable/TaskActionsMenu.test.tsx)
