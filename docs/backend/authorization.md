# Authorization and Policies

## Define the Contract Before Coding

Separate these decisions explicitly:

- **Route capability:** Which permission allows a user to attempt the operation?
- **Resource visibility:** Which resource rows may the user discover?
- **Record visibility:** Does a visible resource expose every record or only records matching additional domain metadata?
- **Mutation scope:** Which visible records may the user create, update, move, or delete?
- **UI capability:** Which controls and interaction mechanics must be available for each returned resource or record?

Do not infer one decision from another. In particular, shared program membership may make an entire coworker resource visible without filtering that coworker's records by program, and readable data does not imply writable data. Ask the user when any dimension is product-specific or ambiguous.

<a id="translate-the-access-contract"></a>

## Put Authority in One Place

- Keep route capability checks permission-based: `requirePermission(...)` in `preValidation`.
- Check the requested target in a route guard: an async `preHandler` that reads the validated params, query, or body and throws. Put guards owned by one page in its `policies/<feature>.policies.ts`; shared guards, such as `programCycleGuard`, live in `backend/src/common/policies/`.
- Scope row queries with the shared SQL helpers in `backend/src/common/policies/`: `programAccessScope`, `staffReadScope`, and `staffWriteScope`. A helper used by one feature, such as `accountRoleScope`, stays in that feature's policies. Add a helper only for a relationship that differs; do not add per-domain aliases.
- Services own domain state, transactions, locking, and audits. They apply SQL scope inside their queries and do not call route guards. A check on a stored owner that must hold the row lock, such as an hours entry's staff member, stays in the locked lookup and selects its scope with the SQL helper.

## Enforce Reads and Writes

- Apply read predicates in both resource discovery and record queries. Direct filters must not reveal resources excluded from discovery.
- Keep resource-wide visibility distinct from record metadata. A relationship exposing the whole resource must not accidentally re-filter its records by that relationship's metadata.
- Apply write scope in the locked authoritative lookup, or check it against data read inside the same transaction.
- Return `404` rather than `403` when the established contract conceals whether an out-of-scope record exists.
- Derive explicit capability fields such as `writable` from the same policy used by mutations when consumers need resource- or record-specific behavior.
- Reuse the same capability for add targets, cell actions, item mechanics, row menus, modal choices, dashboard actions, and cross-resource moves.
- When readable resources include non-writable coworkers, initialize personal workflows and dashboards from the user's writable resource rather than incidental response order. Still allow explicit selection of readable coworkers for read-only dashboards when the product requires it.

## Avoid Authority Leaks

- Frontend controls, requested resource IDs, query filters, and client-supplied assignee IDs are never authorization.
- Do not infer mutation authority from read visibility, role names in a consumer, response order, or record metadata.
- Keep administrator breadth and staff self-scope explicit in policy code.

## Authorization Failure Status

The default follows [Google AIP-211](https://google.aip.dev/211):

- Check the requested operation's authorization before exposing resource existence.
- Return 403 when authorization fails, whether the requested record exists or not.
- Return 404 when the caller is authorized but the requested record is missing.
- When a missing record prevents its authorization check, check the applicable
  parent or collection permission before returning 404.

Use the existing route and domain policies to establish authority; this does not
require a separate unrestricted existence query. Preserve explicitly established
concealment contracts until the owning feature's policy is deliberately changed.

For program and session operations, administrators and project managers have global
program scope; other users need a program assignment. Known program IDs are
authorized from that scope before the program or cycle assignment is loaded.
A missing program-cycle assignment therefore returns 404 to assigned staff.

A direct session URL carries no parent program ID. Its scoped lookup grants access
only to authorized sessions. When no session matches, global program users get
404; scoped users get 403 because authority over a missing session's parent
cannot be established. Do not probe an inaccessible session to distinguish it
from a missing one. Route capability checks still run first in every case.

## Add or Change a Permission

Roles group permissions. Route checks use the access token's permission set;
[authentication](auth.md#how-permissions-flow-into-a-token) owns how that set is
issued and refreshed. `requirePermission(...)` requires all named capabilities;
`requireAnyPermission(...)` accepts any listed capability, as used by
[shared reference data](reference-data.md).

1. Add the permission to the owning feature's `<feature>.permissions.ts` union, which [Permission](../../backend/src/common/types/auth.ts) composes.
2. Add a forward-only migration inserting it into `user_permissions` and assigning roles through `user_role_has_permissions`.
3. Add the permission check to each affected route in the standard [hook order](middleware.md#request-ordering).
4. Update the frontend [Permission union](../../frontend/src/auth/authContext.ts).
5. Test missing capabilities and the affected roles' record scope.

## Verify the Matrix

Cover administrator, own resource, shared readable resource, and unrelated resource. When resource visibility is broader than record metadata, include a record with no matching program or domain association to prove the boundary is truly the resource row. Verify reads, direct filtered reads, create, update, move/reassign, delete, returned capability fields, and absent consumer controls as applicable.
