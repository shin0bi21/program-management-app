# Frontend

The frontend is a React and TypeScript app. TanStack Query loads and caches server
data, react-hook-form runs the forms, and every API type comes from the backend
contracts.

```text
Route → page → table, calendar, dashboards → modal → action hook → API adapter → backend
```

## Implement a Feature

These guides follow the order you build a feature, once its backend contract exists.
Use each one as a reference when you reach that part, and skip any your feature
doesn't have.

1. [Build the page](01-page.md)
2. [Add the table](02-table.md)
3. [Add the calendar](03-calendar.md)
4. [Add the dashboards](04-dashboard.md)
5. [Build the modal](05-modal.md)
6. [Connect the saves](06-action-hook.md)

Every guide has the same four parts: **Scaffold** gives you a starting point,
**Implement** walks through the work, **Lint** lists what is checked for you, and
**Test** says what to cover.

Two lint checks apply everywhere: a scaffolded file fails until you build it, and a
test file keeps its setup first, then its tests, then its helper functions.
