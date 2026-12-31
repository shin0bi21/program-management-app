# 2. Define the Contract

The database holds the records. A contract says what each route accepts and
returns, and both the backend and the frontend take their types from it.

It lives in the feature's `contracts/<name>.schemas.ts`, written with Zod.

## Scaffold

For a new feature, name its folder, its domain, and the capabilities it needs:

```bash
npm run --silent scaffold:backend -- feature admin/budgets budget table calendar
```

This creates the contract, plus the policy, service, and route stubs that the next
guides fill in. Shared files go in `common/`, and each capability gets its own
folder. Test files come with them, listing what to cover.

`admin` is a product area. When none of the existing areas fits, add yours to
[scripts/architecture/backend.ts](../../scripts/architecture/backend.ts) first.

| To add | Run `npm run --silent scaffold:backend --` with |
|---|---|
| A capability to an existing feature | `capability admin/budgets budget dashboard` |
| A field with fixed choices, such as a status | `reference budget status`, which prints the code to paste |

Add `--dry-run` to `feature` or `capability` to list the files without creating
them. Stubs and test files fail until you build them.

## Implement

1. **Describe the record** once, as the API returns it. Every read and save sends
   that same shape.
2. **Describe each request** with its rules and error messages. The form uses the
   same rules, so users see the same messages.
3. **Clean up input here**, such as trimming text or turning blanks into `null`, so
   both sides save the same value. Match the database's length limits and checks.
4. **Send dates as text:** `YYYY-MM-DD` for a calendar date, `HH:mm` for a clock
   time, and an ISO timestamp for a moment something happened. Never convert a
   calendar date or clock time between timezones.
5. **List a `response` for every route that returns JSON.** Fields it doesn't list
   aren't sent.
6. **Export the types** with `z.infer`. Neither side writes its own type for API
   data.

Rules shared by several features live in `backend/src/common/contracts/`.

**Example:** [task.schemas.ts](../../backend/src/features/staff/tasks/common/contracts/task.schemas.ts)

## Lint

- Files sit in the folder and use the name the scaffold gives them.
- The frontend imports from the backend only through contracts.
- A table's sort keys come from its `<domain>SortKeySchema`.
- Fixed choices are typed the way the `reference` outline shows.

## Test

Test each rule once, in `<name>.schemas.test.ts` beside the contract: the values it
accepts, the values it rejects, and the values it cleans up.

**Example:** [task.schemas.test.ts](../../backend/src/features/staff/tasks/common/contracts/task.schemas.test.ts)
