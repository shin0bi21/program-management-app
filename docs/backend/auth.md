# Authentication

Sign-in is built in. Every protected route gets a verified `request.user` with
the user's ID, role, and permissions, so features don't handle sessions. This
page explains how it works, for when you need to debug it or change the auth
feature itself.

## Sign-In Flow

```mermaid
flowchart TD
    Login[POST /api/auth/login] --> Credentials{Valid credentials and active account?}
    Credentials -->|No| Denied[Reject login]
    Credentials -->|Yes| Trusted{Trusted device?}
    Trusted -->|No| Code[Email a 2FA code]
    Code --> Verify[POST /api/auth/verify]
    Verify --> Session[Start a session and set its cookie]
    Trusted -->|Yes| Session
    Session --> Me[GET /api/auth/me: who is signed in]
    Session --> Logout[POST /api/auth/logout]
    Logout --> End[Delete the session and clear the cookie]
```

| Rule | Value |
|---|---|
| Lockout | 5 wrong passwords or codes lock the account for 15 minutes |
| 2FA code | Expires after 5 minutes |
| Session | Expires 8 hours after sign-in or the latest renewal |
| Trusted device | Skips 2FA for 30 days |
| Invitation link | Expires after 7 days |

## Sessions

Signing in creates a `user_sessions` row and sends its random token in an
`httpOnly` session cookie (`__Host-session` in production, `session` locally).
On every protected request, `authenticate` looks up the session and sets
`request.user` and `request.session`.

- A protected request renews the session and cookie once at least 15 minutes have passed
  since sign-in or the last renewal. The request continues without a retry.
- The user's role, permissions, and account status are read each time, so a
  change applies on their next request.
- A password reset ends all of the user's sessions and any sign-in in progress.

## Codes and Links

- 2FA codes and reset links each work once.
- New accounts get an invitation email with a set-password link; setting the
  password activates the account.
- The database stores only a SHA-256 hash of session, reset, and invitation
  tokens.

## Record Auth Events

Sign-in activity (logins, lockouts, 2FA, logouts, password resets) is logged
through `authLog.service.ts`; its `AuthEvent` type lists the event names. A
failure to log never blocks the sign-in itself. IP addresses are stored hashed.
