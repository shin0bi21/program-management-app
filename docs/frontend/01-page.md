# 1. Build the Page

The page is where a feature comes together. It loads what its parts share, then
hands each part what it needs.

## What It Owns

- The user's permissions, as `canWrite`
- Reference data, such as the staff and programs in the filters
- Saved preferences: search, filters, and the current view
- The selected record
- The query keys its table and action hook share

It leaves loading rows to the table and calendar, loading summaries to the
dashboards, and saving to the action hook.

## Set Up

1. Create the page and its four hooks:

   ```bash
   npm run scaffold:frontend -- page Admin/Budgets Budget --with referenceData,preferences,selection,actions
   ```

   - **Reference data** loads the lists the filters need.
   - **Preferences** restores the saved search, filters, and view. It returns `ready`
     once they're restored.
   - **Selection** keeps the selected record.
   - **Actions** runs the saves. Leave it as a stub until
     [Connect the Saves](06-action-hook.md).

2. Add the route and its read permission to `PROTECTED_ROUTES` in
   [App.tsx](../../frontend/src/app/App.tsx). Add its link to
   [AppNavigation](../../frontend/src/app/components/AppNavigation/AppNavigation.tsx),
   shown only when `canOpen` allows the path.
3. Fill in the page in the order [Tasks.tsx](../../frontend/src/pages/Staff/Tasks/Tasks.tsx)
   uses: query keys, permissions, reference data and preferences, selection and
   actions, messages, dashboards, then the table and calendar.
4. Pass everything to `PageContainer`, which lays out the title, search, filters,
   view menu, dashboards, and current view.

## Lifecycle

1. **Open.** The page shows its layout right away. It hides write buttons from
   read-only users, and the views wait until preferences are `ready`. If reference
   data fails, the page says so and stays usable.
2. **Filter and switch views.** The table and calendar share the same applied
   filters.
3. **Select.** Clicking a row or item updates the dashboards for that record.
4. **Save and delete.** An edit updates the selected record. Deleting it clears
   the selection.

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
