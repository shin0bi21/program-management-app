# 2. Control Access

The auth layer has two parts. Account authentication establishes who is calling.
Role-based access then decides what they may attempt and which records they may
read or change. Routes run them in that order, before validation; see the
[request order](04-routes.md#follow-the-request-order).

## Part 1: Authenticate the Account

### Session Flow

```mermaid
flowchart TD
    Login[POST /api/auth/login] --> Credentials{Valid credentials and active account?}
    Credentials -->|No| Denied[Reject login]
    Credentials -->|Yes| Trusted{Trusted device?}
    Trusted -->|No| Code[Email a 2FA code]
    Code --> Verify[POST /api/auth/verify]
    Verify --> Session[Issue access token and refresh cookie]
    Trusted -->|Yes| Session
    Session --> Refresh[POST /api/auth/refresh]
    Refresh --> Rotate[Replace refresh token and issue access token]
    Session --> Logout[POST /api/auth/logout]
    Logout --> Revoke[Revoke refresh token and blacklist access token]
```

Only active accounts may log in. Five consecutive failed password attempts lock an
account for 15 minutes. A 2FA code expires after 5 minutes. Adding or reconfirming
a trusted device during 2FA sets trust for 30 days. Login responses use
`requiresVerification: true` when the caller must enter a 2FA code; the frontend
API, Login page, and re-login dialog use the same field.

### Tokens

| Contract | Access token | Refresh token |
|---|---|---|
| Secret | `JWT_SECRET` | `REFRESH_SECRET` |
| TTL | 4 hours | 8 hours |
| Sent as | `Authorization: Bearer` header | `httpOnly` cookie (`sameSite: 'strict'`, `secure` in production only) |
| Contains `role` + `permissions[]` | ✓ | ✗ |
| `tokenType` claim | `'access'` | `'refresh'` |
| Stored in DB | ✗ (blacklist only on logout) | ✓ (`user_refresh_tokens` table) |

[auth.ts](../../backend/src/common/types/auth.ts) owns the JWT payload types. The
base payload allows `iat` and `exp` to be omitted when signing because
`jsonwebtoken` stamps them; verified token types require both.

`signAccessToken` and `signRefreshToken` in
[auth.service.ts](../../backend/src/features/auth/common/services/auth.service.ts) are the
only signing owners. They set the secret, expiry, and token discriminator; required
secrets use `requireEnv()`.

The [auth hooks](../../backend/src/common/http/authHooks.ts) verify the signature,
require the access discriminator, check revocation, and call `isAccountActive` in
[accountStatus.service.ts](../../backend/src/features/auth/common/services/accountStatus.service.ts)
on every protected request before attaching `request.user`. Inactive, invited, or
missing credentials are rejected with 403, even for an already-issued access token.
Database failures propagate to the global error handler; the hooks do not query the
database directly.

### Keep Sessions Secure

- Refresh checks the signature and a matching, unexpired, unrevoked database
  record. Inserting the replacement and revoking the old token commit in one
  transaction.
- Tokens from one login share a token family. Reuse of a rotated-out refresh token
  revokes its family and requires login again.
- Consume one-time secrets atomically. 2FA uses a conditional update; password
  reset claims a valid token with a locked update. A separate read followed by a
  write can allow concurrent reuse.
- Password reset revokes the user's active refresh tokens and activates invited
  accounts.
- Logout handles either token independently and tolerates expired or invalid
  tokens. Persistence failures propagate, and the route clears the refresh cookie
  even on failure. Access-token revocation updates the local cache immediately;
  other processes refresh stale caches on protected requests after 60 seconds.

[tokenRevocation.service.ts](../../backend/src/features/auth/common/services/tokenRevocation.service.ts)
owns revocation. Logic shared by the auth hooks and auth services belongs in
services or utilities; services must not import HTTP hooks.

Reset forms and requests call the replacement password `newPassword`; confirmation
stays within frontend validation. Reset and invitation URLs carry a raw token,
while `user_password_reset_tokens.token_hash` stores its SHA-256 digest.

### Invite an Account

The [account service](../../backend/src/features/settings/accounts/common/services/account.service.ts)
creates invited credentials with an unusable password and sends a 7-day activation
link to `/reset-password?token=...`. Youth credential creation reuses this
mechanism. The normal password-reset endpoint sets the password and promotes
`invited` to `active`.

Invitation changes and password-reset issuance and completion lock the user row
before validating credential state or claiming reset tokens. Revocation
invalidates earlier links; a reset must still have current credentials when its
token is consumed. Email is sent after the issuing transaction commits.

### Record Auth Events

Use [authLog.service.ts](../../backend/src/features/auth/common/services/authLog.service.ts)
for login, lockout, 2FA, trusted-device, logout, password-reset, and token-reuse
events. Its `AuthEvent` union owns the event names. Logging failures are reported
without failing the auth operation.

Pass the request IP to the service; never store it raw. Auth logs store an
HMAC-SHA256 hash of the IPv4 /24 or IPv6 /64 prefix. `LOG_HMAC_SECRET` overrides
the `JWT_SECRET` fallback, so production can rotate it independently. Changing the
HMAC secret changes correlation across logs. Email remains stored in plaintext, so
IP hashing does not make these records anonymous.

## Part 2: Authorize with Roles and Policies

### Define the Contract Before Coding

Separate these decisions explicitly:

- **Route capability:** Which permission allows a user to attempt the operation?
- **Resource visibility:** Which resource rows may the user discover?
- **Record visibility:** Does a visible resource expose every record or only
  records matching additional domain metadata?
- **Mutation scope:** Which visible records may the user create, update, move, or
  delete?
- **UI capability:** Which controls and interaction mechanics must be available
  for each returned resource or record?

Do not infer one decision from another. Shared program membership may make an
entire coworker resource visible without filtering that coworker's records by
program, and readable data does not imply writable data. Ask the user when any
dimension is product-specific or ambiguous.

### Roles and Permissions

Route access and mutations are permission-based. Roles group permissions in the
database and may also shape authorized results; a role check never replaces the
route permission check.

| Role | Permissions and scope |
|------|-------------|
| `admin` | All defined permissions; manages staff, project manager, and administrator accounts |
| `project_manager` | All staff permissions plus `write:programs`; all-program scope for programs, cycles, rosters, and sessions; staff authority over youth accounts only and staff scope in other workflows |
| `staff` | Operational permissions assigned by migrations; manages youth accounts only; program scope through assignments |
| `youth` | *(none)* |

Staff program scope is assignment-based for every program. A program's
`enrollment_required` flag controls whether youth must enroll before attendance; it
does not grant staff access. Administrators can assign both enrolled- and
open-roster programs to staff accounts. Project managers' all-program scope does
not grant administrator scope over accounts or coworkers' hours and tasks.

Permissions reach a request through the access token:

1. On login and verify, `auth.service.ts` loads the role and its permissions.
2. Both `role` and `permissions` are embedded in the access token payload.
3. `requirePermission(...)` requires every named permission and
   `requireAnyPermission(...)` accepts any of them; both read
   `request.user.permissions`, never `request.user.role`.
4. Refresh reloads the role and permissions, so a permission change takes effect
   on the next rotation, not midway through an access token's lifetime.

### Add or Change a Permission

1. Add the permission to the owning feature's `common/policies/<feature>.policies.ts` union,
   which [Permission](../../backend/src/common/types/auth.ts) composes.
2. Add a forward-only migration inserting it into `user_permissions` and assigning
   roles through `user_role_has_permissions`.
3. Add the permission check to each affected route in the standard
   [request order](04-routes.md#follow-the-request-order).
4. Update the frontend [Permission union](../../frontend/src/auth/authContext.ts).
5. Test missing capabilities and the affected roles' record scope with the
   [access matrix](06-testing.md#cover-the-access-matrix).

Minimal shared lookups accept the consuming workflow's capability rather than
management access; [Reference Data](reference-data.md) lists them.

### Put Authority in One Place

- Keep route capability checks permission-based: `requirePermission(...)` in
  `preValidation`.
- Check the requested target in a route guard: an async `preHandler` that reads the
  validated params, query, or body and throws. Put guards owned by one page in its
  `policies/<feature>.policies.ts`; shared guards, such as `programCycleGuard`, live
  in `backend/src/common/policies/`.
- Scope row queries with the shared SQL helpers in `backend/src/common/policies/`:
  `programAccessScope`, `staffReadScope`, and `staffWriteScope`. A helper used by one
  feature, such as `accountRoleScope`, stays in that feature's policies. Add a helper
  only for a relationship that differs; do not add per-domain aliases.
- Services own domain state, transactions, and locking. They apply SQL scope inside
  their queries and do not call route guards. A check on a stored owner that must
  hold the row lock, such as an hours entry's staff member, stays in the locked
  lookup and selects its scope with the SQL helper.

### Enforce Reads and Writes

- Apply read predicates in both resource discovery and record queries. Direct
  filters must not reveal resources excluded from discovery.
- Keep resource-wide visibility distinct from record metadata. A relationship
  exposing the whole resource must not re-filter its records by that
  relationship's metadata.
- Apply write scope in the locked authoritative lookup, or check it against data
  read inside the same transaction.
- Derive capability fields such as `writable` from the same policy the mutations
  use, and reuse that capability for add targets, cell actions, item mechanics, row
  menus, modal choices, dashboard actions, and cross-resource moves.
- When readable resources include non-writable coworkers, initialize personal
  workflows and dashboards from the user's writable resource rather than incidental
  response order. Still allow explicit selection of readable coworkers for read-only
  dashboards when the product requires it.

### Avoid Authority Leaks

- Frontend controls, requested resource IDs, query filters, and client-supplied
  assignee IDs are never authorization.
- Do not infer mutation authority from read visibility, role names in a consumer,
  response order, or record metadata.
- Keep administrator breadth and staff self-scope explicit in policy code.

### Choose 403 or 404

The default follows [Google AIP-211](https://google.aip.dev/211):

- Check the requested operation's authorization before exposing resource existence.
- Return 403 when authorization fails, whether the requested record exists or not.
- Return 404 when the caller is authorized but the requested record is missing.
- When a missing record prevents its authorization check, check the applicable
  parent or collection permission before returning 404.

Use the existing route and domain policies to establish authority; this does not
require a separate unrestricted existence query. Preserve established concealment
contracts, which return 404 for an out-of-scope record, until the owning feature's
policy is deliberately changed.

For program and session operations, known program IDs are authorized from the
user's program scope before the program or cycle assignment is loaded, so a missing
program-cycle assignment returns 404 to assigned staff. A direct session URL carries
no parent program ID, and its scoped lookup grants access only to authorized
sessions. When no session matches, global program users get 404; scoped users get
403, because authority over a missing session's parent cannot be established. Do not
probe an inaccessible session to distinguish it from a missing one.
