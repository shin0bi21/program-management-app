# Frontend

The frontend is a React and TypeScript app. TanStack Query loads and caches
server data, react-hook-form runs the forms, and every API type comes from the
backend contracts.

```text
Route → page → table, calendar, dashboards → modal → action hook → API adapter → backend
```

A page's action hook connects a save back to the table, calendar, and dashboards
on screen.

## Development Flow

Build a feature in this order, once its backend contract exists:

1. [Build the page](01-page.md).
2. [Add the table](02-table.md).
3. [Add the calendar](03-calendar.md).
4. [Add the dashboards](04-dashboard.md).
5. [Build the modal](05-modal.md).
6. [Connect the saves](06-action-hook.md).

Skip any part your feature doesn't have. Each guide covers what the part owns, how
to set it up, its lifecycle, and its tests. The tests check the lifecycle steps in
the same order.

## Files

A feature lives in its page folder. Staff Tasks has every part, so the guides use
it as their main example:

```text
frontend/src/pages/Staff/Tasks/
├── Tasks.tsx                     the page
├── api/tasks.api.ts              requests shared by several parts
├── hooks/
│   ├── data/                     reference data
│   ├── preferences/              saved search, filters, and views
│   ├── selection/                the selected record
│   └── actions/                  saves and deletes
└── components/
    ├── TaskTable/                TaskTable.tsx, its api/ and hooks/
    ├── TaskCalendar/
    ├── TaskDashboard/
    └── TaskModal/
```

Code used by several parts moves up to the page, and code used by several pages
moves to `frontend/src/common/`.
[scripts/architecture/frontend.ts](../../scripts/architecture/frontend.ts) defines
the layout; ESLint and the scaffold both read it.

## Scaffold a Part

The scaffold creates each part's main file in the right folder and names the live
file to build it like. Its help is the command reference:

```bash
npm run --silent scaffold:frontend -- --help
```

Add `--dry-run` to see the files first. You add the part's data hook, API adapter,
and tests as its guide describes.

## Rules for Every Part

### Load Data

1. **Write one function per request** in the nearest `api/<name>.api.ts`, typed
   from the backend contract, including what it returns. Pass along the query's
   `signal` so a request stops when its screen closes.
2. **Load it in a hook** beside the component that shows it.
3. **Wait for `ready`** when a request depends on saved filters, so the first
   request already has them.

### Show Dates

1. **Keep dates as the text the API sends**, in the query, the form, and the save.
   Format them only for display, with `frontend/src/common/utils/date.ts` and
   `time.ts`.
2. **Use `getDate()` for today**, and `Temporal.PlainDate` for date math. Don't build
   a JavaScript `Date`, which can shift the day between timezones.

### Show Messages

1. **The part that failed shows the message.** A table reports its own failed load;
   the page doesn't repeat it.
2. **Offer Retry** when loading again could fix it, and keep the data already on
   screen.
3. **Use the shared components:** `LoadingSpinner` while loading and
   `MessageOverlay` for messages. `Table`, `TimelineCalendar`, `Dashboard`, and
   `Modal` already include them.

### Test

1. **Test loaded data through the component that shows it.** Mock the API function
   and let the real hook run. A hook that only loads data has no test of its own;
   one with its own logic does.
2. **Use the app's real menus and modals**, and click them by label.
3. **Leave shared behavior to the shared component's test.** `Table.test.tsx`
   already proves paging and sorting, for example.
4. **Build records with the factories** in `frontend/src/tests/factories/`, and
   render with the helpers in `frontend/src/tests/`.
5. **Use a Playwright test** in `frontend/playwright/tests/` for layout, scrolling,
   and browser focus, which Vitest can't check.
6. **Keep every test file in one order:** shared data, mocks, and setup, then the
   tests, then helper functions.
