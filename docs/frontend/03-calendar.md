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
| `hooks/use<Domain>CalendarData.ts` | Loads ranges with `useDataBuffer` and applies saved changes |
| `<Domain>Item/<Domain>Item.tsx` | Builds the calendar item for one record |

## Implement

### What It Owns

- Loading the records for the dates on screen
- Its rows, such as one per staff member
- How each record looks, and which gestures it allows

It leaves the filters, selected record, and saves to the page. The shared
`TimelineCalendar` handles scrolling, dragging, and loading more dates.

### Set Up

Take the page's `ready`, `filters`, `dateRange`, `canWrite`, `actions`,
`selection`, and `calendarCacheRef`, as in
[TaskCalendar.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskCalendar/TaskCalendar.tsx).

Two of those are specific to the calendar:

- **`dateRange`** is the first and last day it can show, taken from the selected
  cycles. Without it, the calendar loads nothing.
- **`calendarCacheRef`** lets the action hook update the calendar after a save. The
  data hook puts two functions on it, `upsert` and `remove`, and clears them when the
  calendar closes.

### Lifecycle

1. **Load.** Once `ready` with dates, the calendar requests the range on screen
   with the page's filters.
2. **Read-only.** Without `canWrite`, or when the record or row isn't `writable`,
   it turns off adding, editing, and dragging.
3. **Select.** Clicking a row or item passes it to the page.
4. **Add.** Clicking an empty day opens the modal with that row and date filled in.
5. **Edit and delete.** The item's menu calls the page's actions.
6. **Move and resize.** Dragging saves the new dates. A successful move selects the
   record; a failed one leaves everything as it was.
7. **Update after a save.** A saved record appears in its new place. A deleted
   record, or one that no longer matches the filters, disappears.

## Lint

- The calendar sits in its own folder, named as the scaffold names it.
- Labels come from the record or its reference data, never from a list in the frontend.
- Code finds elements by ID, role, or data attribute, never by CSS class.

## Test

| Step | Check |
|---|---|
| Load | The request has the date range and filters, and the records appear |
| Read-only | Nothing can be added, edited, or dragged |
| Select | A clicked row or item reaches the page |
| Add | The action gets the clicked row and date, only where the user can write |
| Edit and delete | Each action gets the right record, only when it's writable |
| Move and resize | The action gets the new dates, and a failed move keeps the selection |
| Update after a save | `upsert` and `remove` change what's shown |

Test the item in its own file: what it shows, and what its menu does.

**Example:** [TaskCalendar.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskCalendar/TaskCalendar.test.tsx)
