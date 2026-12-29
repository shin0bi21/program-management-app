import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import escapeHtml from 'escape-html';
import { sql, type TransactionSql } from '../../../common/db/client.ts';
import { sendEmail, send2FACode } from '../../../common/utils/emailService.ts';
import { hashDeviceFingerprint } from './deviceUtils.service.ts';
import { createSession, deleteSession, getSession } from './session.service.ts';
import { authLog as logAuthEvent } from './authLog.service.ts';
import { lockAccountUser } from '../../admin/accounts/common/services/account.service.ts';
import { transaction } from '../../../common/services/dataService.ts';
import type {
  UserCredentials,
  Users,
  UserPasswordResetTokens,
  UserTrustedDevices,
} from '../../../common/types/database.ts';
import type { DbRow } from '../../../common/types/db.ts';
import { requireEnv } from '../../../common/utils/env.ts';
import type { AuthSession } from '../contracts/auth.schemas.ts';
import {
  LockedError,
  UnauthorizedError,
  TooManyRequestsError,
  NotFoundError,
  ForbiddenError,
  BadRequestError,
  InternalServerError,
} from '../../../common/errors.ts';

const FRONTEND_URL = requireEnv('FRONTEND_URL');

// Security constants
const TRUSTED_DEVICE_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const AUTH_CODE_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const PASSWORD_RESET_EXPIRY_MS = 60 * 60 * 1000; // 1 hour
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;
const MAX_RESET_EMAILS_PER_HOUR = 3;

const INVALID_LOGIN = 'Invalid email or password';

// Generate dummy hash at startup for timing attack protection on invalid emails
const DUMMY_HASH = bcrypt.hashSync('dummy_password_for_timing_attack_protection', 10);

type SignInCredential = DbRow<Pick<UserCredentials, 'user_id' | 'email' | 'password_hash' | 'status'>>;

type LoginCredentialsRow = SignInCredential & DbRow<Pick<Users, 'first_name'>>;

interface StartedSession {
  /** Raw session token for the cookie. */
  token: string;
  session: AuthSession;
}

interface AttemptResult {
  accepted: boolean;
  /** The recorded failure; absent when accepted or when the account doesn't exist. */
  attempt?: { failedLoginAttempts: number; lockedUntil?: string };
}

type LoginResult =
  | { type: 'requiresVerification'; userId: string }
  | ({ type: 'success' } & StartedSession);

/**
 * Checks the password and active account, then starts 2FA or returns a session for an accepted device.
 * Wrong passwords count toward the account's lockout; email and persistence failures propagate.
 * @param email - Validated account address used to find credentials.
 * @param password - Raw password compared against the stored hash.
 * @param deviceFingerprint - Browser device identifier to compare with unexpired trusted-device records.
 * @returns A user ID awaiting verification, or the started session and its cookie token.
 * @example loginUser('alex@example.org', password) // requiresVerification unless a device/bypass is accepted
 */
export async function loginUser(
  email: string,
  password: string,
  deviceFingerprint?: string,
  ipAddress?: string,
): Promise<LoginResult> {
  // 1. Load credentials and account status.
  const [credential] = await sql<LoginCredentialsRow[]>`
    SELECT
      credentials.user_id,
      credentials.email,
      credentials.password_hash,
      credentials.status,

      account_user.first_name
    FROM user_credentials credentials
    JOIN users account_user ON account_user.id = credentials.user_id
    WHERE credentials.email = ${email}
    LIMIT 1
  `;

  // 2. Compare the password, using a dummy hash for unknown emails.
  const isValid = await bcrypt.compare(password, credential?.passwordHash ?? DUMMY_HASH);

  if (!credential) {
    await logAuthEvent({ event: 'login_failure', email, ipAddress });
    throw new UnauthorizedError(INVALID_LOGIN);
  }

  // 3. Reject a locked account or wrong password, counting the failure.
  await requireValidAttempt(credential.userId, async () => isValid, { event: 'login_failure', message: INVALID_LOGIN, ipAddress });

  // 4. Require an active account.
  if (credential.status !== 'active') {
    throw new ForbiddenError('Account is deactivated');
  }

  // 5. Allow an explicit 2FA bypass only in local development.
  if (isTwoFactorDisabled()) {
    return completeLogin(credential, 'local_development', ipAddress);
  }

  // 6. Check for an unexpired trusted device before requiring 2FA.
  if (deviceFingerprint) {
    const deviceHash = hashDeviceFingerprint(deviceFingerprint);

    const trustedDevices = await sql<DbRow<UserTrustedDevices>[]>`
      SELECT *
      FROM user_trusted_devices
      WHERE user_id = ${credential.userId}
        AND device_hash = ${deviceHash}
        AND expires_at > NOW()
      LIMIT 1
    `;

    if (trustedDevices.length > 0) {
      return completeLogin(credential, 'trusted_device', ipAddress, deviceHash);
    }
  }

  // 7. Remove expired and used verification codes.
  await sql`
    DELETE
    FROM user_auth_codes
    WHERE user_id = ${credential.userId}
      AND (expires_at < NOW() OR used_at IS NOT NULL)
  `;

  const code = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + AUTH_CODE_EXPIRY_MS);

  // 8. Save a fresh five-minute verification code, unless a reset replaced the password meanwhile.
  await transaction(credential.userId, async trx => {
    await requireUnchangedPassword(trx, credential);
    await trx`
      INSERT INTO user_auth_codes (user_id, code, expires_at)
      VALUES (${credential.userId}, ${code}, ${expiresAt})
    `;
  });

  // 9. Send the code and record the verification request.
  await send2FACode(credential.email, code, credential.firstName);
  await logAuthEvent({ event: '2fa_sent', userId: credential.userId, email: credential.email, ipAddress });

  return { type: 'requiresVerification', userId: credential.userId };
}

/**
 * Consumes an unused verification code, checks current account status, and issues a session.
 * Wrong codes count toward the account's lockout.
 * @param code - Emailed six-digit code for userId; expired/used codes are rejected.
 * @param trustDevice - Whether to store the supplied device fingerprint for 30 days.
 * @returns The started session and its cookie token; required persistence failures reject.
 * @example verify2FACode(userId, '123456', false) // session without registering a trusted device
 */
export async function verify2FACode(
  userId: string,
  code: string,
  trustDevice: boolean,
  deviceFingerprint?: string,
  deviceName?: string,
  ipAddress?: string,
): Promise<StartedSession> {
  // 1. Load the account before using the code, so a password reset from here on stops the sign-in.
  const [credential] = await sql<SignInCredential[]>`
    SELECT
      credentials.user_id,
      credentials.email,
      credentials.password_hash,
      credentials.status
    FROM user_credentials credentials
    WHERE credentials.user_id = ${userId}
    LIMIT 1
  `;

  // 2. Consume an unexpired, unused code; reject a locked account or wrong code, counting the failure.
  await requireValidAttempt(userId, async trx => {
    const codes = await trx<{ id: string }[]>`
      UPDATE user_auth_codes
      SET used_at = NOW()
      WHERE user_id = ${userId}
        AND code = ${code}
        AND expires_at > NOW()
        AND used_at IS NULL
      RETURNING id
    `;
    return codes.length > 0;
  }, { event: '2fa_failed', message: 'Invalid or expired code', ipAddress });

  // 3. Require an active account.
  if (!credential) {
    throw new NotFoundError('User not found');
  }

  if (credential.status !== 'active') {
    throw new ForbiddenError('Account is inactive');
  }

  if (trustDevice && deviceFingerprint) {
    const deviceHash = hashDeviceFingerprint(deviceFingerprint);
    const expiresAt = new Date(Date.now() + TRUSTED_DEVICE_EXPIRY_MS);

    // 4. Find an existing trust record for the supplied device.
    const [existingDevice] = await sql<DbRow<{ id: string }>[]>`
      SELECT id
      FROM user_trusted_devices
      WHERE user_id = ${credential.userId}
        AND device_hash = ${deviceHash}
      LIMIT 1
    `;

    // 5. Renew or register the device's trust for 30 days.
    if (existingDevice) {
      await sql`
        UPDATE user_trusted_devices
        SET expires_at = ${expiresAt}
        WHERE id = ${existingDevice.id}
      `;
    } else {
      await sql`
        INSERT INTO user_trusted_devices (user_id, device_hash, device_name, expires_at)
        VALUES (${credential.userId}, ${deviceHash}, ${deviceName || 'Unknown Device'}, ${expiresAt})
      `;
      await logAuthEvent({ event: 'trusted_device_added', userId: credential.userId, email: credential.email, ipAddress, metadata: { deviceName: deviceName || 'Unknown Device' } });
    }
  }

  // 6. Start the session.
  const started = await startSession(credential);

  await logAuthEvent({ event: '2fa_verified', userId: credential.userId, email: credential.email, ipAddress });
  return started;
}

/**
 * Sends another verification code to an active account, allowing at most three requests in five minutes.
 * Missing/inactive accounts and rate limits reject; completion waits for email delivery.
 * @example await resend2FACode(userId) // sends a fresh five-minute code
 */
export async function resend2FACode(userId: string, ipAddress?: string): Promise<void> {
  // 1. Enforce at most three code requests in five minutes.
  const recentCodes = await sql<{ count: string }[]>`
    SELECT COUNT(*) as count
    FROM user_auth_codes
    WHERE user_id = ${userId}
      AND created_at > NOW() - INTERVAL '5 minutes'
  `;

  if (Number(recentCodes[0]?.count) >= 3) {
    throw new TooManyRequestsError('Too many code requests. Please wait before requesting another code.');
  }

  // 2. Load the recipient and require an active account.
  const credentials = await sql<(
    DbRow<Pick<UserCredentials, 'email' | 'status'>> &
    DbRow<Pick<Users, 'first_name'>>
  )[]>`
    SELECT
      credentials.email,
      credentials.status,

      account_user.first_name
    FROM user_credentials credentials
    JOIN users account_user ON account_user.id = credentials.user_id
    WHERE credentials.user_id = ${userId}
    LIMIT 1
  `;

  const [credential] = credentials;
  if (!credential) {
    throw new NotFoundError('User not found');
  }
  if (credential.status !== 'active') {
    throw new ForbiddenError('Account is inactive');
  }

  // 3. Remove expired and used verification codes.
  await sql`
    DELETE
    FROM user_auth_codes
    WHERE user_id = ${userId}
      AND (expires_at < NOW() OR used_at IS NOT NULL)
  `;

  const code = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + AUTH_CODE_EXPIRY_MS);

  // 4. Save a fresh five-minute verification code.
  await sql`
    INSERT INTO user_auth_codes (user_id, code, expires_at)
    VALUES (${userId}, ${code}, ${expiresAt})
  `;

  // 5. Send the replacement code and record the request.
  await send2FACode(credential.email, code, credential.firstName);
  await logAuthEvent({ event: '2fa_resent', userId, email: credential.email, ipAddress });
}

/**
 * Issues a one-hour reset link for current credentials, then awaits email delivery after commit.
 * Missing or concurrently changed addresses, and accounts already sent three links in the past hour,
 * return without sending email, so the caller never learns whether an account exists.
 * @example await requestPasswordReset('unknown@example.org') // resolves without revealing absence
 */
export async function requestPasswordReset(email: string, ipAddress?: string): Promise<void> {
  // 1. Find the account without revealing whether the address exists.
  const [account] = await sql<{ userId: string }[]>`
    SELECT user_id
    FROM user_credentials
    WHERE email = ${email}
    LIMIT 1
  `;

  if (!account) return;

  // 2. Prepare a one-hour reset token.
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_EXPIRY_MS);

  const credential = await transaction(account.userId, async trx => {
    // 3. Lock the user while checking credentials and issuing the token.
    const accountExists = await lockAccountUser(trx, account.userId);
    if (!accountExists) return undefined;

    // 4. Recheck the address and credentials after acquiring the lock.
    const [current] = await trx<{ userId: string; email: string; firstName: string }[]>`
      SELECT
        credentials.user_id,
        credentials.email,

        account_user.first_name
      FROM user_credentials credentials
      JOIN users account_user ON account_user.id = credentials.user_id
      WHERE credentials.user_id = ${account.userId} AND credentials.email = ${email}
    `;
    if (!current) return undefined;

    // 5. Stop at the account's hourly limit; the lock keeps parallel requests from exceeding it.
    const [recent] = await trx<{ count: number }[]>`
      SELECT COUNT(*)::int AS count
      FROM user_password_reset_tokens
      WHERE user_id = ${current.userId} AND created_at > NOW() - INTERVAL '1 hour'
    `;
    if (recent && recent.count >= MAX_RESET_EMAILS_PER_HOUR) return undefined;

    // 6. Store the reset token for the current credentials.
    await trx`
      INSERT INTO user_password_reset_tokens (user_id, token_hash, expires_at)
      VALUES (${current.userId}, ${tokenHash}, ${expiresAt})
    `;
    return current;
  });
  if (!credential) return;

  // 7. Build the reset email with an escaped recipient name.
  const resetUrl = `${FRONTEND_URL}/reset-password?token=${rawToken}`;
  const safeFirstName = escapeHtml(credential.firstName);
  const emailHtml = `
    <h2>Password Reset Request</h2>
    <p>Hi ${safeFirstName},</p>
    <p>You requested to reset your password. Click the link below to reset it:</p>
    <a href="${resetUrl}">Reset Password</a>
    <p>This link will expire in 1 hour.</p>
    <p>If you didn't request this, please ignore this email.</p>
  `;

  // 8. Send the email and record the request after commit.
  await sendEmail(credential.email, 'Password Reset Request', emailHtml);
  await logAuthEvent({ event: 'password_reset_requested', userId: credential.userId, email: credential.email, ipAddress });
}

/**
 * Consumes a valid reset link under the account lock, sets its password, and ends every session and unfinished sign-in.
 * Invited credentials become active; other statuses stay unchanged. Missing credentials or stale links are 400.
 * @param rawToken - Raw emailed secret; only its hash is queried/stored.
 * @param newPassword - Validated replacement password, hashed before acquiring transaction locks.
 * @example await resetUserPassword(invitationToken, password) // activates that invitation once
 */
export async function resetUserPassword(rawToken: string, newPassword: string, ipAddress?: string): Promise<void> {
  // 1. Hash the token and replacement password before acquiring database locks.
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const passwordHash = await bcrypt.hash(newPassword, 10);

  // 2. Find an unexpired, unused reset token; its account is recorded on the reset.
  const [candidate] = await sql<DbRow<Pick<UserPasswordResetTokens, 'id' | 'user_id'>>[]>`
    SELECT id, user_id
    FROM user_password_reset_tokens
    WHERE token_hash = ${tokenHash} AND expires_at > NOW() AND used_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1
  `;
  if (!candidate) throw new BadRequestError('Invalid or expired reset token');

  const resetUserId = await transaction(candidate.userId, async trx => {
    // 3. Lock the user so revocation and password reset run in sequence.
    const accountExists = await lockAccountUser(trx, candidate.userId);
    if (!accountExists) {
      throw new BadRequestError('Invalid or expired reset token');
    }

    // 4. Claim the token only if it remains valid after the lock wait.
    const consumedTokens = await trx<{ userId: string }[]>`
      UPDATE user_password_reset_tokens
      SET used_at = NOW()
      WHERE id = ${candidate.id} AND token_hash = ${tokenHash}
        AND expires_at > NOW() AND used_at IS NULL
      RETURNING user_id
    `;

    if (consumedTokens.length === 0) {
      throw new BadRequestError('Invalid or expired reset token');
    }

    // 5. Save the password and activate invited credentials.
    const updated = await trx<{ userId: string }[]>`
      UPDATE user_credentials
      SET password_hash = ${passwordHash},
          status = CASE
            WHEN status = 'invited' THEN 'active'
            ELSE status
          END
      WHERE user_id = ${candidate.userId}
      RETURNING user_id
    `;
    if (!updated.length) throw new BadRequestError('Invalid or expired reset token');

    // 6. End every session and unfinished sign-in in the same transaction.
    await trx`DELETE FROM user_sessions WHERE user_id = ${candidate.userId}`;
    await trx`DELETE FROM user_auth_codes WHERE user_id = ${candidate.userId}`;
    return candidate.userId;
  });

  // 7. Record the completed reset after commit.
  await logAuthEvent({ event: 'password_reset_completed', userId: resetUserId, ipAddress });
}

/**
 * Ends the cookie's session and records the logout; a missing or already ended session is fine.
 * Persistence failures reject, while security logging remains best effort.
 * @example await logoutUser(request.cookies.session) // the session stops working immediately
 */
export async function logoutUser(token?: string, ipAddress?: string): Promise<void> {
  const userId = token ? await deleteSession(token) : undefined;
  await logAuthEvent({ event: 'logout', userId, ipAddress });
}

/**
 * Checks one password or code guess, locking the account for 15 minutes after five failures in a row.
 * Only a completed sign-in clears the count, so a correct password doesn't buy more code guesses.
 * Guesses for one account run one at a time, so parallel requests can't get past the lockout.
 * @param check - Reports whether the guess was right, inside the transaction holding the account lock.
 * @param failure - Event to log and message to show for a wrong guess.
 * @example await requireValidAttempt(userId, async () => isValid, { event: 'login_failure', message: 'Invalid email or password' })
 */
async function requireValidAttempt(
  userId: string,
  check: (trx: TransactionSql) => Promise<boolean>,
  { event, message, ipAddress }: { event: 'login_failure' | '2fa_failed'; message: string; ipAddress?: string },
): Promise<void> {
  // The failure is returned, not thrown, so the transaction commits its count.
  const { accepted, attempt } = await transaction<AttemptResult>(userId, async trx => {
    await lockAccountUser(trx, userId);

    const [lockout] = await trx<{ lockedUntil: string }[]>`
      SELECT locked_until
      FROM user_credentials
      WHERE user_id = ${userId} AND locked_until > NOW()
    `;
    if (lockout) throw lockedError(lockout.lockedUntil);
    if (await check(trx)) return { accepted: true };

    // An expired lockout starts a new count.
    const [failed] = await trx<{ failedLoginAttempts: number }[]>`
      UPDATE user_credentials
      SET failed_login_attempts = CASE WHEN locked_until IS NULL THEN COALESCE(failed_login_attempts, 0) + 1 ELSE 1 END,
          locked_until = NULL
      WHERE user_id = ${userId}
      RETURNING failed_login_attempts
    `;
    if (!failed || failed.failedLoginAttempts < MAX_FAILED_ATTEMPTS) return { accepted: false, attempt: failed };

    const lockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
    await trx`UPDATE user_credentials SET locked_until = ${lockedUntil} WHERE user_id = ${userId}`;
    return { accepted: false, attempt: { ...failed, lockedUntil } };
  });
  if (accepted) return;

  await logAuthEvent({ event, userId, ipAddress, metadata: { failedAttempts: attempt?.failedLoginAttempts } });
  if (attempt?.lockedUntil) {
    await logAuthEvent({ event: 'account_locked', userId, ipAddress, metadata: { lockedUntil: attempt.lockedUntil } });
    throw lockedError(attempt.lockedUntil);
  }
  throw new UnauthorizedError(message);
}

/** Tells a locked-out user when to try again. @example lockedError(lockedUntil) // "…Try again in 15 minutes." */
function lockedError(lockedUntil: string) {
  const minutesLeft = Math.ceil((Date.parse(lockedUntil) - Date.now()) / 60_000);
  return new LockedError(`Account locked due to too many failed attempts. Try again in ${minutesLeft} minutes.`);
}

/**
 * Completes an already verified active login by starting a session and logging how it was accepted.
 * @param credential - Current account details after password, active-status, and device checks.
 * @param method - Accepted local bypass or trusted-device path recorded in the security log.
 * @example completeLogin(credentials, 'trusted_device') // success with the started session
 */
async function completeLogin(
  credential: LoginCredentialsRow,
  method: 'local_development' | 'trusted_device',
  ipAddress?: string,
  deviceFingerprintHash?: string,
): Promise<LoginResult> {
  // 1. Start the session.
  const started = await startSession(credential);

  // 2. Record the accepted login method.
  await logAuthEvent({
    event: 'login_success',
    userId: credential.userId,
    email: credential.email,
    ipAddress,
    deviceFingerprintHash,
    metadata: { method },
  });

  return { type: 'success', ...started };
}

/**
 * Records the completed sign-in, clearing earlier failures, then reads back who the new session signs in.
 * A password reset since the credential was loaded rejects the sign-in.
 * @example await startSession(credential) // { token, session: { user, role, permissions } }
 */
async function startSession(credential: SignInCredential): Promise<StartedSession> {
  const token = await transaction(credential.userId, async trx => {
    await requireUnchangedPassword(trx, credential);
    await trx`
      UPDATE user_credentials
      SET last_login = NOW(), failed_login_attempts = 0, locked_until = NULL
      WHERE user_id = ${credential.userId}
    `;
    return createSession(trx, credential.userId);
  });

  const stored = await getSession(token);
  if (!stored) throw new InternalServerError('Session creation returned no record');

  const { user, role, permissions } = stored;
  return { token, session: { user, role, permissions } };
}

/**
 * Locks the account and rejects a sign-in whose password was reset after its credential was loaded.
 * Resets take the same lock, so one can't land between this check and the caller's commit.
 * @example await requireUnchangedPassword(trx, credential) // then issue the code or session
 */
async function requireUnchangedPassword(
  trx: TransactionSql,
  { userId, passwordHash }: Pick<SignInCredential, 'userId' | 'passwordHash'>,
): Promise<void> {
  await lockAccountUser(trx, userId);

  const [unchanged] = await trx<{ userId: string }[]>`
    SELECT user_id
    FROM user_credentials
    WHERE user_id = ${userId} AND password_hash = ${passwordHash}
  `;
  if (!unchanged) throw new UnauthorizedError('Your password was changed. Please sign in again.');
}

/**
 * Allows the explicit 2FA bypass only in local development.
 * @example NODE_ENV='test' with DISABLE_2FA='true' still returns false.
 */
function isTwoFactorDisabled(): boolean {
  return process.env.NODE_ENV === 'development' && process.env.DISABLE_2FA === 'true';
}
