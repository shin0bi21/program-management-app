# 4. Add the Dashboards

A dashboard is a card above the table or calendar. It shows more about the selected
record, such as its notes or totals.

## Scaffold

```bash
npm run scaffold:frontend -- dashboard frontend/src/pages/Admin/Budgets/components BudgetOverviewDashboard
```

This creates the dashboard, its test files, and the files it uses:

| File | Does |
|---|---|
| `api/<name>.api.ts` | Requests the selected record's details |
| `hooks/use<Name>Data.ts` | Loads them; takes the record's ID, or `null` to load nothing |

## Implement

### What It Owns

- Loading its own data for the selected record
- Its title, content, and messages
- Saves only it uses, such as adding a note

It leaves choosing the record to the page. The shared `Dashboard` decides when to
show the spinner, failed load, empty message, or content.

### Set Up

1. Take the selected record, or `null`, and `canWrite`. When its actions need
   different permissions, take one prop for each.
2. Pass `Dashboard` the `title`, `loading`, `error`, `emptyMessage`, and `action`,
   as in [ProgramOverviewDashboard.tsx](../../frontend/src/pages/Programming/Programs/components/ProgramOverviewDashboard/ProgramOverviewDashboard.tsx).

Two things keep it correct when the page changes around it:

- **The selected record may not be on the table's current page,** so give the
  dashboard its own request, even when the table has some of the same data.
- **The user may select another record while a modal is open,** so open modals with
  `useOpenModal(record?.id)`. It closes them when the selection changes.

### Lifecycle

1. **Nothing selected.** It asks the user to choose: "Select a program to view its
   overview." No request is sent.
2. **Loading.** The spinner replaces the previous record's content.
3. **Failed load and retry.** It shows what failed, with Retry.
4. **Empty.** It says there's nothing yet: "No follow-up notes recorded."
5. **Data.** It shows the record's content.
6. **Read-only.** Write buttons are hidden. A button the user has permission for
   stays visible but disabled until its data is ready.
7. **Actions.** Each button opens its modal or report. A dashboard that saves its
   own data reloads it afterward.

## Lint

- The dashboard sits in its own folder, named as the scaffold names it.
- Modals open with `useOpenModal()`.

## Test

| Step | Check |
|---|---|
| Nothing selected | The message shows and nothing is requested |
| Loading | The previous record's content is gone |
| Failed load and retry | The message shows, and Retry loads the data |
| Empty | The empty message shows |
| Data | The content matches the response |
| Read-only | Write buttons are hidden |
| Actions | Each button does its job; a save or delete updates the content |

**Example:** [ProgramOverviewDashboard.test.tsx](../../frontend/src/pages/Programming/Programs/components/ProgramOverviewDashboard/ProgramOverviewDashboard.test.tsx)
