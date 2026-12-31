# 1. Build the Page

The page is where a feature comes together. It loads what its parts share, then
hands each part what it needs.

## Scaffold

```bash
npm run scaffold:frontend -- page Admin/Budgets Budget --with referenceData,preferences,selection,actions
```

This creates the page, four hooks, the API file for its saves, and their test files:

| Hook | Does |
|---|---|
| Reference data | Loads the lists the filters need |
| Preferences | Restores the saved search, filters, and view, then returns `ready` |
| Selection | Keeps the selected record |
| Actions | Runs the saves; leave it as a stub until [Connect the Saves](06-action-hook.md) |

## Implement

### What It Owns

- The user's permissions, as `canWrite`
- Reference data, such as the staff and programs in the filters
- Saved preferences: search, filters, and the current view
- The selected record
- The query keys its table and action hook share

It leaves loading rows to the table and calendar, loading summaries to the
dashboards, and saving to the action hook.

### Set Up

1. Add the route and its read permission to `PROTECTED_ROUTES` in
   [App.tsx](../../frontend/src/app/App.tsx). Add its link to
   [AppNavigation](../../frontend/src/app/components/AppNavigation/AppNavigation.tsx),
   shown only when `canOpen` allows the path.
2. Fill in the page in the order [Tasks.tsx](../../frontend/src/pages/Staff/Tasks/Tasks.tsx)
   uses: query keys, permissions, reference data and preferences, selection and
   actions, messages, dashboards, then the table and calendar.
3. Pass everything to `PageContainer`, which lays out the title, search, filters,
   view menu, dashboards, and current view.

### Load Data

The table, calendar, and dashboards load data the same way:

1. **Write one function per request** in the nearest `api/<name>.api.ts`. Pass along
   the query's `signal` so a request stops when its screen closes.
2. **Load it in a hook** beside the component that shows it.
3. **Wait for `ready`** when a request depends on saved filters, so the first request
   already has them.

### Show Messages

1. **The part that failed shows the message.** A table reports its own failed load;
   the page doesn't repeat it.
2. **Offer Retry** when loading again could fix it, and keep the data already on
   screen.
3. **Use the shared components:** `LoadingSpinner` while loading and `MessageOverlay`
   for messages. `Table`, `TimelineCalendar`, `Dashboard`, and `Modal` already include
   them.

### Lifecycle

1. **Open.** The page shows its layout right away. It hides write buttons from
   read-only users, and the views wait until preferences are `ready`. If reference
   data fails, the page says so and stays usable.
2. **Filter and switch views.** The table and calendar share the same applied
   filters.
3. **Select.** Clicking a row or item updates the dashboards for that record.
4. **Save and delete.** An edit updates the selected record. Deleting it clears
   the selection.

## Lint

- Files sit in the page's folder under the names the scaffold gives them.
- Requests go through an `api/<name>.api.ts` file, which takes its types from the
  backend contract and states what each function returns.
- Shared code never imports from a page.

## Test

The page test checks each connection once. Stand in for the table, calendar, and
dashboards, which have their own tests.

| Step | Check |
|---|---|
| Open | Read-only users get no write buttons; the page still works when reference data fails |
| Filter and switch views | A filter applied in one view reaches the other |
| Select | A selected record reaches the dashboards |
| Save and delete | Add opens the modal, a save updates the selection, and a delete clears it |

**Example:** [Tasks.test.tsx](../../frontend/src/pages/Staff/Tasks/Tasks.test.tsx)

Test the preferences and selection hooks beside their own files, such as
[useTaskSelection.test.ts](../../frontend/src/pages/Staff/Tasks/hooks/selection/useTaskSelection.test.ts).

These apply to the tests in every guide that follows:

1. **Test loaded data through the component that shows it.** Mock the API function and
   let the real hook run. A hook that only loads data has no test of its own.
2. **Use the app's real menus and modals**, and click them by label.
3. **Leave shared behavior to the shared component's test.** `Table.test.tsx` already
   proves paging and sorting, for example.
4. **Build records with the factories** in `frontend/src/tests/factories/`, and render
   with the helpers in `frontend/src/tests/`.
5. **Use a Playwright test** in `frontend/playwright/tests/` for layout, scrolling, and
   browser focus, which Vitest can't check.
