# 3. Add the Calendar

The calendar shows the same records as the table, placed by date. Users can add,
move, and resize records directly on it.

## Scaffold

```bash
npm run scaffold:frontend -- calendar frontend/src/pages/Admin/Budgets/components BudgetCalendar
```

This creates the calendar, its test files, and the files it uses:

| File | Does |
|---|---|
| `api/<domain>Calendar.api.ts` | Requests the records in a date range |
| `hooks/use<Domain>CalendarData.ts` | Loads ranges with `useDataBuffer` and drops saved records that no longer match the filters |
| `<Domain>Item/<Domain>Item.tsx` | Builds the calendar item for one record |

## Implement

### What It Owns

- Loading the records for the dates on screen
- Its rows, such as one per staff member
- How each record looks, and which gestures it allows
- "+ Add", each item's menu, and saving moves and resizes
- Updating the screen after a save, and showing a change that failed

It leaves the filters and selected record to the page, and the form and its save to
the [modal](05-modal.md). The shared `TimelineCalendar` handles scrolling, dragging,
and loading more dates.

### Set Up

Take the page's `queryKey`, `ready`, `filters`, `dateRange`, and `selection`,
as in
[TaskCalendar.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskCalendar/TaskCalendar.tsx).

Keep the same order inside as the table: rows, updates after a save, add and edit,
moves and other changes, delete, then items. Pass "+ Add" to `TimelineCalendar` as
`actions`.

`dateRange` is the first and last day the calendar can show, taken from the selected
cycles. Without it, the calendar loads nothing.

### Lifecycle

1. **Load.** Once `ready` with dates, the calendar requests the range on screen
   with the page's filters.
2. **Read-only.** When the record or row isn't `writable`, the calendar
   turns off adding, editing, and dragging.
3. **Select.** Clicking a row or item passes it to the page.
4. **Add.** "+ Add" opens a blank modal. Clicking an empty day opens it with that row
   and date filled in.
5. **Edit and delete.** The item's menu opens the modal or `ConfirmModal`.
6. **Move, resize, and other changes.** These save without a modal. A successful move
   or resize selects the record. If the save fails, everything stays as it was and
   `MessageOverlay` says so.

### Update After a Save

| Update | After an add, edit, move, or other change | After a delete |
|---|---|---|
| Calendar | `upsertRecord` | `removeRecord` |
| Selection | Pass it the saved record | Pass it the deleted ID |
| Dashboards that use the record | Reload them | Reload them |

A new record doesn't need a reload, because its own row and dates say where it goes.

## Lint

- The calendar sits in its own folder, named as the scaffold names it.
- Labels come from the record or its reference data, never from a list in the frontend.
- Code finds elements by ID, role, or data attribute, never by CSS class.

## Test

| Step | Check |
|---|---|
| Load | The request has the date range and filters, and the records appear |
| Read-only | Nothing can be added to, edited, or dragged when it isn't `writable` |
| Select | A clicked row or item reaches the page |
| Add | The modal gets the clicked row and date, only where the user can write; the saved record appears |
| Edit | The modal gets the record; the item, selection, and dashboards update |
| Other changes | The request, and that a record that no longer matches a filter disappears |
| Delete | It asks first, then the item and selection clear |
| Move and resize | The request, the new place, and the selection; a failure shows its message and changes nothing |

For add and edit, stand in for the modal and call its `onSaved` with a saved record.
Test the item in its own file: what it shows, and what its menu does.

**Example:** [TaskCalendar.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskCalendar/TaskCalendar.test.tsx)
