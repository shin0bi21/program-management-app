# 3. Add Access and Policies

The contract says what the feature sends and receives. Before writing the service,
decide who it serves and what they can do with each record. Sign-in is already handled: every protected route knows
who the user is and what their role is.

Your job is to answer two questions:

- **May this user use the feature at all?** Their **role** decides: admin, staff,
  or youth. Each page and route names the access it needs, such as `staff`.
- **Which records may they see or change?** A **policy** decides, such as "only
  hours they logged themselves".

## Scaffold

The generated routes already ask for staff access. There is no policy stub, because
most features only use the shared policies.

## Implement

### Step 1: Plan Who Can Do What

Before writing code, answer these questions for your feature. Ask the product
owner when an answer isn't obvious.

| Question | Example answer for a Budgets page |
|---|---|
| Who can open the page and call each route? | Staff, and only administrators can delete a budget |
| Which programs can they see? | The programs they're assigned to |
| Within those, which records can they see? | Every budget line in a visible program |
| Which records can they change? | Lines they created, unless they're an administrator |
| Which buttons should each record show? | Edit and delete only on lines they can change |

The first answer is the access you set in Step 2. The rest become
policies, which you apply in Steps 3 to 5.

### Step 2: Set the Access

[access.schemas.ts](../../backend/src/common/contracts/access.schemas.ts) lists the
roles behind each kind of access, for the API and the pages alike:

| Access | Roles | Use it for |
|---|---|---|
| `staff` | Admin and staff | Everyday work: most pages and routes |
| `admin` | Admin | Accounts, program settings, and edit history |
| None | Anyone signed in | A user's own account settings and preferences |

Access covers reading and writing together. When staff can read something that only
administrators change, give those write routes `admin`.

1. Add `requireAccess('staff')` or `requireAccess('admin')` to each route.
2. Set the same `access` on the page's `PROTECTED_ROUTES` entry in
   `frontend/src/app/App.tsx`, which controls who can open it.
3. To hide a button that only administrators can use, check
   `hasAccess(role, 'admin')` in the page.

A new role goes in `userRoleSchema` and in each access it should have, with a
migration that adds it to `user_roles`.

**You're done when** each role can open only the pages you planned for it.

### Step 3: Limit Which Records They Reach

Access opens the feature, but it doesn't say which records the user can work
with. Staff who can open Hours still shouldn't see hours from programs they have
nothing to do with. A **scope** handles this: it's a condition you add to the
query, so the database returns only the records the user can reach.

Pick the scopes by what the record belongs to:

| Record belongs to | Who can see it | Who can change it |
|---|---|---|
| A staff member (tasks, hours) | `staffReadScope`: that person, and anyone who shares a youth program with them | `staffWriteScope`: only that person |
| A program (sessions, attendance) | `programAccessScope`: anyone assigned to the program | `programAccessScope`: the same people |
| Neither (youth profiles, leads) | Anyone who can use the feature | Anyone who can use the feature |

Scopes don't limit administrators.

Filters aren't scopes. Choosing a program or cycle in a filter only narrows what
the user can already see.

**If none of these fit,** write your own in `common/policies/<domain>.policies.ts`. Name it
`<domain>ReadScope` or `<domain>WriteScope`, or `<domain>AccessScope` when one
rule covers both. For example, budget lines can be changed only by the person who
created them, or by an administrator:

```ts
/** Limits rows to budget lines the user can change: their own, or everyone's for administrators. */
export function budgetWriteScope(user: SessionUser, createdBy: SqlFragment) {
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
user's role and the policies decide what they can do.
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
| Their role can't use the feature | 403 | A youth account opening Hours |
| They can't see the record, or it doesn't exist | 404 | Editing an entry of someone outside their programs |
| They can see the record but not change it | 403 | Editing a coworker's entry |
| They picked a program or staff member they can't use | 403 | Logging hours for a coworker |

An administrator who picks a deactivated staff member gets a 404, because access
isn't the problem.

## Lint

- A route that asks for access checks sign-in first.
- Policy files sit in `policies/`, named `<name>.policies.ts`.

Lint can't tell whether a route uses the wrong scope, so check it against your plan
from Step 1.

## Test

[auth.routes.test.ts](../../backend/src/features/auth/routes/auth.routes.test.ts)
requests every route as each role. It expects staff access by default, so add a route
to its list when it's for administrators or for anyone signed in. Features don't repeat
those checks.

Shared policies already have tests. When you wrote your own, test it in
`<name>.policies.test.ts` beside it: who it lets through, and who it stops.

**Example:** [staff.policies.test.ts](../../backend/src/common/policies/staff.policies.test.ts)
