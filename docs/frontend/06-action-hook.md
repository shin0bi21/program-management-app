# 6. Connect the Saves

The action hook runs the page's saves. It opens the modal, sends the request, and
updates everything on screen that shows the record.

## Scaffold

The page scaffold already created this hook and its test file. To add it to an existing
page:

```bash
npm run scaffold:frontend -- hook Admin/Budgets actions Budget
```

## Implement

### What It Owns

- Opening the add, edit, and delete modals
- Sending each save
- Updating the table, calendar, selection, and dashboards afterward

It leaves the form to the modal and the selected record to the page. A save that
only one dashboard uses stays in that dashboard.

### Set Up

1. Take the page's query keys and a callback for each selection change, such as
   `onTaskSynced` and `onTaskRemoved`.
2. Return `add`, `edit`, `delete`, any other changes, `actionError`, and, when the
   page has a calendar, `calendarCacheRef`. See
   [useTaskActions.ts](../../frontend/src/pages/Staff/Tasks/hooks/actions/useTaskActions.ts).
3. Put the updates after a save in one function, so every kind of save runs the
   same ones.

After each save, update everything that shows the record:

| Update | After a create | After an edit | After a delete |
|---|---|---|---|
| Table | Reload it | `replaceInfiniteListRow` | `removeInfiniteListRow` |
| Calendar | `upsert` | `upsert` | `remove` |
| Selection | No change | Tell the page | Tell the page |
| Dashboards that use the record | Reload them | Reload them | Reload them |

An edit replaces the row using the record the save returned, so the table keeps its
place. A create reloads the table because only the server knows where the new row
belongs.

### Lifecycle

1. **Create.** `add` opens the modal, then the save runs the updates.
2. **Edit.** `edit` opens the modal with the record, then the save runs the updates.
3. **Other changes.** A status change or calendar move saves without a modal. When
   the change can move a record in or out of a filtered table, reload that table.
4. **Delete.** `delete` opens `ConfirmModal`, then removes the record everywhere.
5. **Failures.** Nothing on screen changes. The modal shows its own failed save. A
   change made without a modal sets `actionError`, which the page shows.

## Lint

- The hook sits in the page's `hooks/actions/` folder.
- Its requests go through the page's `api/<name>.api.ts`.

## Test

Load a row into the table's cache, then run each action. Check the request and what
changed.

| Step | Check |
|---|---|
| Create | The request, and that the table and dashboards reload |
| Edit | The request, the updated row, and the selection |
| Other changes | The request, the updated row, and any table that reloads |
| Delete | The row is gone and the page is told |
| Failures | The message is set, and the row and selection are unchanged |

**Example:** [useTaskActions.test.ts](../../frontend/src/pages/Staff/Tasks/hooks/actions/useTaskActions.test.ts)
