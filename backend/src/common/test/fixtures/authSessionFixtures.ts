/**
 * Auth suite helpers — covers the entire auth flow:
 *   login, 2FA verify, resend, logout, password-reset, full flow.
 */
import crypto from 'crypto';
import { hashDeviceFingerprint } from '../../../features/auth/services/deviceUtils.service.ts';
import { sql, seedTestUser, deleteTestUser } from '../db.ts';
import type { SeededUser } from '../db.ts';

// ─── Trusted Device ──────────────────────────────────────────────────────────

/**
 * Creates credentials and an unexpired trusted-device record for login tests.
 * @param emailPrefix - Prefix for the unique fixture email address.
 * @example await seedTrustedDeviceUser('trusted-login') // user and raw device fingerprint
 */
export async function seedTrustedDeviceUser(
  emailPrefix: string = 'trusted',
): Promise<{ user: SeededUser; deviceFingerprint: string }> {
  const user = await seedTestUser({ email: `${emailPrefix}-${Date.now()}@test.local` });
  const deviceFingerprint = `test-device-fp-${Date.now()}`;
  const deviceHash = hashDeviceFingerprint(deviceFingerprint);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await sql`
    INSERT INTO user_trusted_devices (user_id, device_hash, device_name, expires_at)
    VALUES (${user.userId}, ${deviceHash}, 'Test Device', ${expiresAt})
  `;

  return { user, deviceFingerprint };
}

// ─── 2FA ─────────────────────────────────────────────────────────────────────

/**
 * Reads the newest unused, unexpired verification code for an account.
 * @param userId - Account whose emailed verification code is needed.
 * @example await get2FACode(userId) // six-digit code, or null when none is available
 */
export async function get2FACode(userId: string): Promise<string | null> {
  const [codeRow] = await sql<{ code: string }[]>`
    SELECT code
    FROM user_auth_codes
    WHERE user_id = ${userId}
      AND expires_at > NOW()
      AND used_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1
  `;
  return codeRow?.code ?? null;
}

/**
 * Stores an expired code so verification tests can exercise rejection.
 * @param code - Code to submit to the verification endpoint.
 * @example await insertExpired2FACode(userId, '888888') // code expired one minute ago
 */
export async function insertExpired2FACode(userId: string, code: string = '999999') {
  await sql`
    INSERT INTO user_auth_codes (user_id, code, expires_at)
    VALUES (${userId}, ${code}, NOW() - INTERVAL '1 minute')
  `;
}

// ─── Password Reset ──────────────────────────────────────────────────────────

/**
 * Stores a one-hour reset-token hash and returns the raw secret for a request.
 * @param userId - Account receiving the reset link.
 * @example await insertResetToken(userId) // raw token accepted once by password reset
 */
export async function insertResetToken(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await sql`
    INSERT INTO user_password_reset_tokens (user_id, token_hash, expires_at)
    VALUES (${userId}, ${tokenHash}, ${expiresAt})
  `;

  return rawToken;
}

/**
 * Stores an expired reset-token hash and returns the raw secret for rejection tests.
 * @param userId - Account receiving the expired reset link.
 * @example await insertExpiredResetToken(userId) // raw token expired one minute ago
 */
export async function insertExpiredResetToken(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  await sql`
    INSERT INTO user_password_reset_tokens (user_id, token_hash, expires_at)
    VALUES (${userId}, ${tokenHash}, NOW() - INTERVAL '1 minute')
  `;

  return rawToken;
}

/**
 * Stores a consumed reset-token hash and returns the raw secret for reuse tests.
 * @param userId - Account whose reset link has already been consumed.
 * @example await insertUsedResetToken(userId) // raw token rejected as already used
 */
export async function insertUsedResetToken(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await sql`
    INSERT INTO user_password_reset_tokens (user_id, token_hash, expires_at, used_at)
    VALUES (${userId}, ${tokenHash}, ${expiresAt}, NOW())
  `;

  return rawToken;
}

// ─── Cookie helper ───────────────────────────────────────────────────────────

/**
 * Reads a named cookie value from one or several Set-Cookie response headers.
 * @param name - Cookie name to match exactly; a missing cookie returns undefined.
 * @example extractCookie(response.headers, 'session') // raw session token
 */
export function extractCookie(headers: Record<string, unknown>, name: string): string | undefined {
  const setCookieHeaders = headers['set-cookie'];
  let cookies: string[] = [];
  if (Array.isArray(setCookieHeaders)) cookies = setCookieHeaders;
  else if (typeof setCookieHeaders === 'string') cookies = [setCookieHeaders];

  const match = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  return match ? (match.split(';')[0]?.split('=').slice(1).join('=') ?? '') : undefined;
}

export { seedTestUser, deleteTestUser, sql };
