# 2. Add Permissions and Policies

Once the data exists, decide who can use it. Sign-in is already handled: every
protected route knows who the user is and which permissions they hold. Your job
is to give the feature its permissions and policies:

| Term | What it decides | Where it lives |
|---|---|---|
| Permission | Whether a user may attempt an operation at all | The feature's permission type, checked on each route |
| Role | Which permissions a user holds | The database, granted by migration |
| Policy | Which records a user may see or change | Scopes and guards in the feature's `policies/` file |

This guide walks you through planning access, adding the permission, and writing
each policy. The scaffold already created the feature's
`common/policies/<feature>.policies.ts` with its permission type.

:::note[Common patterns]
This guide covers the common patterns: permissions, record guards, and read and
write scopes. Your feature may need something outside them. When it does, start
from the closest pattern here and keep its rules, and check with the team before
adding a new one.
:::

## Step 1: Plan Who Can Do What

Before writing code, answer these questions for your feature. Ask the product
owner when an answer isn't obvious.

| Question | Example answer for a Budgets page |
|---|---|
| Which permission lets a user open the page or call the API? | `read:budgets`, and `write:budgets` to change anything |
| Which programs can they see? | The programs they're assigned to |
| Within those, which records can they see? | Every budget line in a visible program |
| Which records can they change? | Lines they created, unless they're an administrator |
| Which buttons should each record show? | Edit and delete only on lines they can change |

The first answer becomes a **permission**. The rest become **policies**.

## Step 2: Add the Permission

The generated policy file holds the feature's permission type:

```ts
export type BudgetPermission = 'read:budgets' | 'write:budgets';
```

1. Add the type to `Permission` in `backend/src/common/types/auth.ts`. Until you
   do, the generated routes won't typecheck.
2. Create a migration that inserts the permissions into `user_permissions` and
   grants them to roles in `user_role_has_permissions`.
3. Set the page's read permission on its `PROTECTED_ROUTES` entry in
   `frontend/src/app/App.tsx`. The route guard and sidebar both use it.

Each route then asks for its own permission, such as
`requirePermission('write:budgets')`:

- **One permission per route.** `read:hours` covers everything the hours query
  returns, including the program and staff names on each entry.
- **Several only when one action changes several features.** Signing up a lead
  creates a youth profile and can enroll them in a program, so it needs all
  three write permissions.
- **Extra records in a response need their own check.** Saving attendance also
  returns the updated youth profile, but only to users with
  `read:youth_profiles`.

| Role | Can reach |
|------|-------------|
| `admin` | Everything; manages all accounts |
| `staff` | Day-to-day work in the programs they're assigned to |
| `youth` | Nothing in the staff app |

## Step 3: Write the Policies

A permission opens the feature. Policies then decide which records the user can
work with. Reading and writing are separate, so a user can often see a record
they can't change:

| | Question | Hours example |
|---|---|---|
| [Read](#limit-what-users-read) | Which records can they see? | Their own hours, and those of coworkers in a shared youth program |
| [Write](#check-what-users-write) | Which records can they change, and to what? | Only their own hours, in a program they're assigned to |

Administrators can do both for everyone.

Most features need only the shared policies in `common/policies/`, in
`program.policies.ts` and `staff.policies.ts`. Write your own in the feature's
policy file when none of them fit.

Lay a policy file out in this order, with a comment above each section it needs:

| Section | Name | Checks | Where it runs |
|---|---|---|---|
| Route policies | Ends in `RouteGuard` | Records named in the URL | On the route, before the handler |
| Access policies, read then write | Ends in `Scope` | Saved rows | In the service's SQL |
| Save policies | Starts with `assert` | Newly chosen values, or a locked record's saved values | Inside the save |

Use `Read` or `Write` in a name when the two rules differ, as they do for staff,
and `Access` when one rule covers both, as it does for programs.

### Limit What Users Read

First decide what a record belongs to. That picks the scope:

| Records belong to | Users see | Scope | Used by |
|---|---|---|---|
| A program | Records in their assigned programs; administrators see every program | `programAccessScope(user, programId)` | Sessions, attendance |
| A staff member | Their own, plus coworkers in a shared youth program; administrators see everyone | `staffReadScope(user, staffId)` | Tasks, hours |
| Neither | Every record, once they have the read permission | None | Youth profiles, leads |

Add the scope to the service's row query, so every list, calendar, and saved
record goes through it:

```ts
WHERE ${staffReadScope(user, query`entry.staff_id`)}
```

- **Program access covers all of its cycles.** Cycles only filter data by date,
  so they have no permissions or policies.
- **A filter is not a policy.** Filters narrow what the user can already see.

### Check What Users Write

A save answers up to three questions, in this order:

| Question | Policy | Where it runs |
|---|---|---|
| 1. Can they reach the program in the URL? | `programAccessRouteGuard` | The route's `preHandler` |
| 2. Can they change this record? | `staffWriteScope(user, permission, staffId)` or `programAccessScope(user, programId)` | The service, when it locks the row |
| 3. Can they use the program or staff member they picked? | `assertProgramChoice(...)`, `assertStaffChoice(...)` | The service, right after the lock |

#### 1. Guard the Request

A guard is an async function that throws when the request names something the
user can't use. For paths that start with `/:programId`, attach the shared one to
the route as its `preHandler`:

```ts
app.put('/:programId/cycles/:cycleId/enrollments', { preValidation: write, preHandler: programAccessRouteGuard, schema }, handler);
```

Records with their own `/:id`, such as hours and tasks, need no guard. The next
two steps check them inside the save.

#### 2. Lock Only Records They Can Change

Add the write scope to the query that locks the row. A record the user can't
change then reads as not found:

```ts
() => getHoursRows(user, trx`
  entry.id = ${id}
  AND ${staffWriteScope(user, 'write:hours', trx`entry.staff_id`)}
`, trx)
```

If the page shows edit buttons per record, return the same scope from the row
query as `writable`, so the buttons match what the API accepts:

```ts
${staffWriteScope(user, 'write:tasks', query`task.staff_id`)} AS writable
```

#### 3. Check New Choices

Users pick programs they can reach. Staff pick only themselves, and administrators
pick anyone with an active staff account.

A record keeps its saved program and staff member, even after the user leaves
that program or the account is deactivated. Only a different choice is checked:

```ts
let previous: Hours | undefined;
if (id) previous = await lockHours(trx, id, user);
await assertProgramChoice(user, input.programId, previous?.programId, trx);
await assertStaffChoice(user, input.staffId, previous?.staffId, trx);
```

| Someone leaves a program, then | Result |
|---|---|
| Opens an old entry for it | The form still shows the program |
| Changes the note and saves | Saved |
| Moves the entry to another program they have | Saved |
| Picks the old program on another entry | Rejected |

The form does its half by passing the record's saved value to `savedOption` on
`FloatingSelect`, or `savedOptions` on a form `Checklist`. The label comes from
the record itself, so [reference data](reference-data.md) only lists what the
user can pick.

:::danger[Never trust the browser]
Hidden buttons, IDs in the request, and filters can all be faked. Only the
user's permissions and the policies decide what they can do.
:::

## Step 4: Choose Between 403 and 404

When a policy rejects a request, the status code tells the caller what went
wrong (following [Google AIP-211](https://google.aip.dev/211)):

1. Check the permission first, then the parent record if the URL names one.
2. If the user isn't allowed, throw `ForbiddenError` (**403**), whether or not
   the record exists.
3. If they're allowed but the record doesn't exist, throw `NotFoundError`
   (**404**).

For Hours, that means:

| Request | Status |
|---|---|
| Staff logs hours for a coworker | 403 |
| Staff picks a program they aren't assigned to | 403 |
| Staff edits or deletes a coworker's entry, even one they can see | 404, because the write scope hides it |
| Administrator picks a deactivated staff member | 404 |
