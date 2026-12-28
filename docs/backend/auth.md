# Authentication

Sign-in is built in. Every protected route gets a verified `request.user` with
the user's ID, role, and permissions, so features don't handle tokens or
sessions. This page explains how it works, for when you need to debug it or
change the auth feature itself.

## Sign-In Flow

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

| Rule | Value |
|---|---|
| Lockout | 5 wrong passwords lock the account for 15 minutes |
| 2FA code | Expires after 5 minutes |
| Trusted device | Skips 2FA for 30 days |
| Invitation link | Expires after 7 days |

## Tokens

| | Access token | Refresh token |
|---|---|---|
| Lasts | 4 hours | 8 hours |
| Sent as | `Authorization: Bearer` header | Secure, `httpOnly` cookie |
| Carries the role and permissions | Yes | No |
| Signed with | `JWT_SECRET` | `REFRESH_SECRET` |

- On every protected request, the auth hooks check the access token, confirm it
  wasn't revoked and the account is still active, then set `request.user`.
- Permissions are read when the token is issued, so a permission change applies
  at the user's next refresh.

## Keep Sessions Secure

- Each refresh replaces the refresh token in one transaction. Reusing an old one
  signs out that whole login.
- 2FA codes and reset tokens are claimed in a single locked update, so each works
  once. Reset links carry the raw token; the database stores its SHA-256 hash.
- New accounts get an invitation email with a set-password link; setting the
  password activates the account.

## Record Auth Events

Sign-in activity (logins, lockouts, 2FA, logouts, password resets, token reuse)
is logged through `authLog.service.ts`; its `AuthEvent` type lists the event
names. A failure to log never blocks the sign-in itself. IP addresses are stored
hashed.
