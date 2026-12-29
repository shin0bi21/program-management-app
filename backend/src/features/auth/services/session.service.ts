import crypto from 'crypto';
import { sql, type QuerySql } from '../../../common/db/client.ts';
import { ForbiddenError, UnauthorizedError } from '../../../common/errors.ts';
import type { Permission, UserRole } from '../../../common/types/auth.ts';
import type { AuthUser } from '../contracts/auth.schemas.ts';

/** Lifetime of a newly issued or renewed session and its cookie. */
export const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;
const SESSION_RENEWAL_INTERVAL_MS = 15 * 60 * 1000;

interface StoredSession {
  user: AuthUser;
  role: UserRole;
  permissions: Permission[];
  /** Null when the user no longer has account credentials. */
  status: string | null;
  expiresAt: string;
}

/**
 * Starts a session, clearing the user's expired ones, and returns its raw token for the cookie.
 * @param db - Pass the open transaction so the session commits with the caller's checks.
 * @example await createSession(trx, userId) // 43-character secret; only its hash is stored
 */
export async function createSession(db: QuerySql, userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');

  await db`DELETE FROM user_sessions WHERE user_id = ${userId} AND expires_at <= NOW()`;
  await db`
    INSERT INTO user_sessions (user_id, token_hash, expires_at)
    VALUES (${userId}, ${hashToken(token)}, ${sessionExpiry()})
  `;

  return token;
}

/**
 * Reads an unexpired session with its user's current role, permissions, and account status.
 * @param token - Raw cookie value.
 * @example await getSession(token) // undefined after logout or expiry
 */
export async function getSession(token: string): Promise<StoredSession | undefined> {
  const [row] = await sql<(AuthUser & Omit<StoredSession, 'user'>)[]>`
    SELECT
      account_user.id,
      account_user.first_name,
      account_user.last_name,
      COALESCE(credentials.email, '') AS email,

      role.name AS role,
      COALESCE((
        SELECT json_agg(permission.name)
        FROM user_role_has_permissions role_permission
        JOIN user_permissions permission ON permission.id = role_permission.permission_id
        WHERE role_permission.role_id = role.id
      ), '[]') AS permissions,

      credentials.status,
      session.expires_at
    FROM user_sessions session
    JOIN users account_user ON account_user.id = session.user_id
    JOIN user_roles role ON role.id = account_user.role_id
    LEFT JOIN user_credentials credentials ON credentials.user_id = account_user.id
    WHERE session.token_hash = ${hashToken(token)}
      AND session.expires_at > NOW()
  `;
  if (!row) return undefined;

  const { id, firstName, lastName, email, ...session } = row;
  return { user: { id, firstName, lastName, email }, ...session };
}

/**
 * Requires an unexpired session and active account. Renews the session after 15 minutes.
 * @returns The authenticated session and whether its cookie needs refreshing.
 * @example const { session, renewed } = await authenticateSession(token);
 */
export async function authenticateSession(token: string): Promise<{ session: StoredSession; renewed: boolean }> {
  const session = await getSession(token);
  if (!session) throw new UnauthorizedError('Your session has expired. Please sign in again.');
  if (session.status !== 'active') throw new ForbiddenError('Account is inactive');

  const lastRenewalMs = Date.parse(session.expiresAt) - SESSION_LIFETIME_MS;
  if (Date.now() - lastRenewalMs < SESSION_RENEWAL_INTERVAL_MS) return { session, renewed: false };

  const [updated] = await sql<{ expiresAt: string }[]>`
    UPDATE user_sessions
    SET expires_at = ${sessionExpiry()}
    WHERE token_hash = ${hashToken(token)}
      AND expires_at > NOW()
    RETURNING expires_at
  `;
  if (!updated) throw new UnauthorizedError('Your session has expired. Please sign in again.');
  return { session: { ...session, expiresAt: updated.expiresAt }, renewed: true };
}

/**
 * Ends a session immediately and returns its user, or undefined when it had already ended.
 * @example await deleteSession(token) // the next request with this cookie is 401
 */
export async function deleteSession(token: string): Promise<string | undefined> {
  const [session] = await sql<{ userId: string }[]>`
    DELETE FROM user_sessions
    WHERE token_hash = ${hashToken(token)}
    RETURNING user_id
  `;
  return session?.userId;
}

/** Hashes a session token for storage and lookup. @example hashToken(token) // 64 hex characters */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Dates a session's expiry from now. @example sessionExpiry() // eight hours ahead */
function sessionExpiry(): Date {
  return new Date(Date.now() + SESSION_LIFETIME_MS);
}
