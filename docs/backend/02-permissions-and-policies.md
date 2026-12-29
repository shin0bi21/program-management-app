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

The generated policy file starts with the feature's permission type:

```ts
export type BudgetPermission = 'read:budgets' | 'write:budgets';
```

1. Add the type to `Permission` in `backend/src/common/types/auth.ts`. Until you
   do, the generated policy and routes won't typecheck.
2. Create a migration that inserts the permissions into `user_permissions` and
   grants them to roles in `user_role_has_permissions`.
3. Set the page's read permission on its `PROTECTED_ROUTES` entry in
   `frontend/src/app/App.tsx`. The route guard and sidebar both use it.

Routes check it with `requirePermission('write:budgets')`.

| Role | Can reach |
|------|-------------|
| `admin` | Everything; manages all accounts |
| `project_manager` | Everything staff can, plus editing programs; sees all programs |
| `staff` | Day-to-day work in the programs they're assigned to |
| `youth` | Nothing in the staff app |

## Step 3: Write the Policies

Each remaining answer from Step 1 becomes one kind of policy. Write the ones
your feature needs, then continue to [Step 4](#step-4-choose-between-403-and-404):

- [Read Scope](#read-scope): which rows a user sees
- [Write Scope](#write-scope): which rows a user may change
- [Record Guard](#record-guard): whether the record named in a request is allowed

Start from the shared policies before writing your own:

| Shared policy | In | Does |
|---|---|---|
| `programAccessScope(user, programId)` | `common/policies/program.policies.ts` | Rows in the user's programs (all programs for admins and project managers) |
| `programCycleGuard` | `common/policies/program.policies.ts` | Route guard for `/:programId/cycles/:cycleId` |
| `staffReadScope(user, staffId)` | `common/policies/staff.policies.ts` | Rows owned by the user or a coworker in a shared youth program (everyone for admins) |
| `staffWriteScope(user, permission, staffId)` | `common/policies/staff.policies.ts` | Rows owned by the user (everyone for admins) |
| `assertSelfOrAdmin(user, permission, staffId, message)` | `common/policies/staff.policies.ts` | Rejects a target staff member other than the user, unless admin |

### Read Scope

A read scope is a SQL condition added to the service's row query, so users only
ever get rows they may see:

```ts
WHERE ${staffReadScope(user, query`task.staff_id`)}
```

Use it in the row query itself, so every list, calendar, and single-record read
gets it.

### Write Scope

A write scope is the same kind of condition, used in two places in the service:

1. **When locking a row to update or delete it**, so a row the user can't change
   reads as not found:

   ```ts
   () => getTaskRows(user, trx`
     task.id = ${taskId}
     AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
   `, trx)
   ```

2. **As the record's `writable` flag** in the row query, so the page shows only
   the buttons the API will accept:

   ```ts
   ${staffWriteScope(user, 'write:tasks', query`task.staff_id`)} AS writable
   ```

### Record Guard

A guard checks the record named in the request body or URL before the handler
runs. Write it in the feature's policy file as an async function that throws:

```ts
export async function taskAssigneeGuard(request: { user: SessionUser; body: { staffId?: string } }) {
  if (request.body.staffId) {
    assertSelfOrAdmin(request.user, 'write:tasks', request.body.staffId, 'Staff can only manage their own tasks');
  }
}
```

Attach it to the route as its `preHandler`. A guard used by several features
goes in `common/policies/` instead.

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

A row hidden by a write scope reads as missing, so it returns 404.
