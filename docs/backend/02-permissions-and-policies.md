# 2. Add Permissions and Policies

The data exists. Before writing the service, decide who it serves and what they
can do with each record. Sign-in is already handled: every protected route knows
who the user is and which permissions they hold. Your job is to give the feature
its permissions and policies:

| Term | What it decides | Where it lives |
|---|---|---|
| Permission | Whether a user may attempt an operation at all | The feature's permission type, checked on each route |
| Role | Which permissions a user holds | The database, granted by migration |
| Policy | Which records a user may see or change | Scopes and guards in the feature's `policies/` file |

This guide walks you through planning access, adding the permission, and picking
the policies. The scaffold already created a stub at
`common/policies/<domain>.policies.ts`.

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

Start the policy file with the feature's permission type:

```ts
export type BudgetPermission = 'read:budgets' | 'write:budgets';
```

1. Add the type to `Permission` in `backend/src/common/types/auth.ts`. Until you
   do, the generated routes won't typecheck.
2. Create a migration that inserts the permissions into `user_permissions` and
   grants them to roles in `user_role_has_permissions`.
3. Set the page's read permission on its `PROTECTED_ROUTES` entry in
   `frontend/src/app/App.tsx`. The route guard and sidebar both use it.

Decide which permission each route will ask for:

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

## Step 3: Pick the Policies

A permission opens the feature. Policies then decide which records the user can
work with. Find what your record belongs to, and use the policies in that row:

| Record belongs to | See it | Change it | Pick it in a form |
|---|---|---|---|
| A staff member (tasks, hours) | `staffReadScope`: their own, and coworkers' in a shared youth program | `staffWriteScope`: only their own | `assertStaffChoice`: only themselves |
| A program (sessions, attendance) | `programAccessScope`: their assigned programs | `programAccessScope`: the same programs | `assertProgramChoice`: the same programs |
| Neither (youth profiles, leads) | The read permission is enough | The write permission is enough | None |

- **Administrators** can see and change everything, and pick any program or
  active staff member.
- **A task or hours entry also names a program**, so its save checks both choices.
- **Paths that start with `/:programId` or `/:sessionId`** also use
  `programAccessRouteGuard` or `sessionAccessRouteGuard`.
- **Cycles and filters are not policies.** They only narrow what the user can
  already see.

A record keeps its saved program and staff member, even after the user leaves
that program or the account is deactivated. Only a different choice is checked:

| Someone leaves a program, then | Result |
|---|---|
| Opens an old entry for it | The form still shows the program |
| Changes the note and saves | Saved |
| Moves the entry to another program they have | Saved |
| Picks the old program on another entry | Rejected |

:::danger[Never trust the browser]
Hidden buttons, IDs in the request, and filters can all be faked. Only the
user's permissions and the policies decide what they can do.
:::

## Step 4: Add Your Own Policy

Skip this step if the shared policies fit. Otherwise, write yours in the
feature's policy file. What it checks decides its kind:

| It checks | Name it | Write it as |
|---|---|---|
| Saved records | `<domain>ReadScope`, `<domain>WriteScope`, or `<domain>AccessScope` when one rule covers both | A SQL condition |
| A value picked in a form | `assert<Domain>Choice` | A function that throws |
| A record named in the URL | `<domain>AccessRouteGuard` | An async function that throws |

For example, budget lines can be changed only by the person who created them, or
by an administrator:

```ts
/** Limits rows to budget lines the user can change: their own, or everyone's for administrators. */
export function budgetWriteScope(user: SessionUser, createdBy: SqlFragment) {
  if (!user.permissions.includes('write:budgets')) return sql`FALSE`;
  if (user.role === 'admin') return sql`TRUE`;

  return sql`${createdBy} = ${user.userId}`;
}
```

## Step 5: Choose Between 403 and 404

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
