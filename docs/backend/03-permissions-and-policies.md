# 3. Add Permissions and Policies

The contract says what the feature sends and receives. Before writing the service,
decide who it serves and what they can do with each record. Sign-in is already handled: every protected route knows
who the user is and which permissions they hold.

Your job is to answer two questions:

- **May this user use the feature at all?** A **permission** decides, such as
  `read:hours`. The user's role, such as admin or staff, sets which permissions
  they have.
- **Which records may they see or change?** A **policy** decides, such as "only
  hours they logged themselves".

## Scaffold

The `feature` command already created `common/policies/<domain>.policies.ts`, where
the feature's permissions and any policies of its own go. It has no test file, because
most features only use the shared policies.

## Implement

### Step 1: Plan Who Can Do What

Before writing code, answer these questions for your feature. Ask the product
owner when an answer isn't obvious.

| Question | Example answer for a Budgets page |
|---|---|
| Which permission lets a user open the page or call the API? | `read:budgets`, and `write:budgets` to change anything |
| Which programs can they see? | The programs they're assigned to |
| Within those, which records can they see? | Every budget line in a visible program |
| Which records can they change? | Lines they created, unless they're an administrator |
| Which buttons should each record show? | Edit and delete only on lines they can change |

The first answer becomes a permission, which you add in Step 2. The rest become
policies, which you apply in Steps 3 to 5.

### Step 2: Add the Permission

Most features need two permissions: one to read and one to write. A route
generally asks for one of them. It asks for more when it changes several features
at once: signing up a lead can also create a youth profile and enroll them, so it
needs all three write permissions.

A response can also include data with its own permission. A program overview shows
average attendance only to users with `read:attendance`, so the service checks for
it before adding that field.

1. List the permissions in the policy file:

   ```ts
   export type BudgetPermission = 'read:budgets' | 'write:budgets';
   ```

2. Add that type to `Permission` in `backend/src/common/types/auth.ts`. The
   generated routes won't typecheck until you do.
3. Create a migration that adds the permissions to `user_permissions` and gives
   them to roles in `user_role_has_permissions`. Administrators get every
   permission, staff get what they need for daily work, and youth accounts get none.
4. Set the page's read permission on its `PROTECTED_ROUTES` entry in
   `frontend/src/app/App.tsx`, which controls who can open the page.

**You're done when** a user with the permission can open the page and one without
it can't.

### Step 3: Limit Which Records They Reach

A permission opens the feature, but it doesn't say which records the user can work
with. Staff with `read:hours` still shouldn't see hours from programs they have
nothing to do with. A **scope** handles this: it's a condition you add to the
query, so the database returns only the records the user can reach.

Pick the scopes by what the record belongs to:

| Record belongs to | Who can see it | Who can change it |
|---|---|---|
| A staff member (tasks, hours) | `staffReadScope`: that person, and anyone who shares a youth program with them | `staffWriteScope`: only that person |
| A program (sessions, attendance) | `programAccessScope`: anyone assigned to the program | `programAccessScope`: the same people |
| Neither (youth profiles, leads) | Anyone with the read permission | Anyone with the write permission |

Scopes don't limit administrators, but their requests still need the permission.

Filters aren't scopes. Choosing a program or cycle in a filter only narrows what
the user can already see.

**If none of these fit,** write your own in the policy file. Name it
`<domain>ReadScope` or `<domain>WriteScope`, or `<domain>AccessScope` when one
rule covers both. For example, budget lines can be changed only by the person who
created them, or by an administrator:

```ts
/** Limits rows to budget lines the user can change: their own, or everyone's for administrators. */
export function budgetWriteScope(user: SessionUser, createdBy: SqlFragment) {
  if (!user.permissions.includes('write:budgets')) return sql`FALSE`;
  if (user.role === 'admin') return sql`TRUE`;

  return sql`${createdBy} = ${user.userId}`;
}
```

### Step 4: Check What They Pick in a Form

A user might be allowed to edit a task, but not to move it to a program they
aren't in. So a save also checks the program and staff member they picked:

- `assertProgramChoice` allows programs they're assigned to. Administrators can
  pick any program.
- `assertStaffChoice` allows only themselves. Administrators can pick any active
  staff member.

A task or hours entry has both, so its save calls both. If your form picks
something else that needs a check, write `assert<Domain>Choice`, which throws when
the choice isn't allowed.

**Only a new choice is checked.** Otherwise, someone who leaves a program couldn't
fix a typo in an old entry. They can still open that entry, edit it, and save it
with the old program. They can't pick that program on a different entry.

:::danger[Never trust the browser]
Hidden buttons, IDs in the request, and filters can all be faked. Only the
user's permissions and the policies decide what they can do.
:::

### Step 5: Check Records Named in the URL

Some paths start with a program or session, such as
`/:programId/cycles/:cycleId/enrollments`. Anyone can type another ID there, so
check that the user can reach that record before the route does any work. A
**route guard** does this: `programAccessRouteGuard` for `/:programId` and
`sessionAccessRouteGuard` for `/:sessionId`.

If your feature's paths start with a different record, write
`<domain>AccessRouteGuard`, an async function that throws when the user can't
reach it.

### Step 6: Choose Between 403 and 404

When a request is rejected, the status code tells the caller what went wrong. One
question decides it: can the user see the record?

| Situation | Status | Hours example |
|---|---|---|
| They lack the permission | 403 | Opening Hours without `read:hours` |
| They can't see the record, or it doesn't exist | 404 | Editing an entry of someone outside their programs |
| They can see the record but not change it | 403 | Editing a coworker's entry |
| They picked a program or staff member they can't use | 403 | Logging hours for a coworker |

An administrator who picks a deactivated staff member gets a 404, because access
isn't the problem.

## Lint

- A route that asks for a permission checks sign-in first.
- Policy files sit in `policies/`, named `<name>.policies.ts`.

Lint can't tell whether a route is missing its permission or uses the wrong scope,
so check both against your plan from Step 1.

## Test

Shared policies already have tests. When you wrote your own, test it in
`<name>.policies.test.ts` beside it: who it lets through, and who it stops.

**Example:** [staff.policies.test.ts](../../backend/src/common/policies/staff.policies.test.ts)
