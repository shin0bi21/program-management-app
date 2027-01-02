# 4. Add the Dashboards

A dashboard is a short card above the table or calendar. It sums up the selected
record in a few values, such as its totals or number of notes, beside its actions.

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
- Its title, values, and messages
- Saves only it uses, such as adding a note

It leaves choosing the record to the page. The shared `Dashboard` decides when to
show the spinner, failed load, empty message, or values. It also draws the buttons and
sets the layout and height, which are the same on every page.

### Set Up

1. Take the selected record, or `null`.
2. Pass `Dashboard` the `title`, `details`, `loading`, `error`, `emptyMessage`, and
   `actions`, as in [ProgramOverviewDashboard.tsx](../../frontend/src/pages/Programming/Programs/components/ProgramOverviewDashboard/ProgramOverviewDashboard.tsx).
3. To let people browse earlier values, pass `navigation` its label and callbacks. Leave
   out a callback to turn its arrow off, as in [HoursCycleDashboard.tsx](../../frontend/src/pages/Staff/Hours/components/HoursDashboard/HoursCycleDashboard/HoursCycleDashboard.tsx).
4. Open anything longer than a value, such as a list or paragraph, in a modal from a
   View button. Give a value an `onClick` only when its label opens something
   the button doesn't, such as one type of note, as in [YouthNotesDashboard.tsx](../../frontend/src/pages/Youth/Profiles/components/YouthDashboard/YouthNotesDashboard/YouthNotesDashboard.tsx).
   The modal's content loads the list itself, so it updates after a save.

Two things keep it correct when the page changes around it:

- **The selected record may not be on the table's current page,** so give the
  dashboard its own request, even when the table has some of the same data.
- **The user may select another record while a modal is open,** so open modals with
  `useOpenModal(record?.id)`. It closes them when the selection changes.

### Lifecycle

1. **Nothing selected.** It asks the user to choose: "Select a program to view its
   overview." No request is sent.
2. **Loading.** The spinner replaces the previous record's values.
3. **Failed load and retry.** It shows what failed, with Retry.
4. **Empty.** The labels always show once a record is selected. Each dashboard chooses
   its own empty value, such as `0`.
5. **Data.** It shows the record's values.
6. **Waiting for data.** A button stays visible but disabled until its data is ready.
7. **Actions.** Each button opens its modal or report. A dashboard that saves its
   own data reloads it afterward.

## Lint

- The dashboard sits in its own folder, named as the scaffold names it.
- Modals open with `useOpenModal()`.

## Test

| Step | Check |
|---|---|
| Nothing selected | The message shows and nothing is requested |
| Loading | The previous record's values are gone |
| Failed load and retry | The message shows, and Retry loads the data |
| Empty | The labels show with the empty value |
| Data | The values match the response |
| Actions | Each button does its job; a save or delete updates the values |

**Example:** [ProgramOverviewDashboard.test.tsx](../../frontend/src/pages/Programming/Programs/components/ProgramOverviewDashboard/ProgramOverviewDashboard.test.tsx)
