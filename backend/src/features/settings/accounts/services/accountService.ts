import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { createRowAudit, updateRowAudit, upsertRecord } from '../../../../common/services/auditRow.ts';
import { audit } from '../../../../common/services/auditService.ts';
import { sql, asTransactionSql } from '../../../../common/db/client.ts';
import type { Users } from '../../../../common/types/database.ts';
import type { DbRow } from '../../../../common/types/db.ts';
import type { AccessTokenPayload, UserRole } from '../../../../common/types/auth.ts';
import type { SetAccountInput } from '../account.schemas.ts';
import { sendStaffInvite, sendYouthInvite, sendInviteEmailChanged, sendEmailChangedOldAddress, sendEmailChangedNewAddress } from '../../../../common/utils/emailService.ts';
import { ConflictError, NotFoundError, InternalServerError, isUniqueViolation } from '../../../../common/errors.ts';
import { getAccountRows, type AccountRow } from './accountRowQuery.ts';
import { assertAccountCreationAccess, assertAccountRoleAccess } from '../policies/account.policies.ts';
import { requireEnv } from '../../../../common/utils/env.ts';

const FRONTEND_URL = requireEnv('FRONTEND_URL');
const INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const EMPLOYEE_ROLES = ['staff', 'project_manager', 'admin'];

/**
 * Creates an invited employee account or replaces an existing one, auditing the canonical change.
 * Access is checked against the locked account's stored role. Invitation and email-change mail is
 * awaited after commit, so delivery failures reject after the account has been saved.
 * @param data - Validated employee fields; an omitted role saves staff. Omitted programIds keeps the
 * saved assignments on update; an empty list clears them.
 * @param user - Signed-in user whose authority is checked and who is recorded on the save.
 * @param id - Existing employee account to replace; omit to create. Unknown IDs are 404.
 * @returns The canonical saved account, including its role, status, and ordered program IDs.
 * @example setAccount({ firstName: 'Alex', lastName: 'Lee', email: 'alex@example.org' }, admin) // invited staff account
 */
export async function setAccount(data: SetAccountInput, user: AccessTokenPayload, id?: string): Promise<AccountRow> {
  const { firstName, lastName, email, role = 'staff', programIds } = data;

  const { previous, saved, inviteToken } = await sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

    // 1. Lock the existing account and authorize from its stored role.
    let previous: AccountRow | undefined;
    if (id) {
      [previous] = await trx<AccountRow[]>`
        ${getAccountRows(trx`u.id = ${id}`, trx)}
        FOR UPDATE OF u, uc
      `;
      if (!previous) throw new NotFoundError('Account not found');
      assertAccountRoleAccess(user, previous.role);
    }
    assertAccountCreationAccess(user, role);
    if (previous && !EMPLOYEE_ROLES.includes(previous.role)) throw new NotFoundError('Staff user not found');

    // 2. Resolve the requested role.
    const [savedRole] = await trx<{ id: string }[]>`SELECT id FROM user_roles WHERE name = ${role}`;
    if (!savedRole) throw new InternalServerError(`Required role '${role}' is not configured`);

    // 3. Save the employee, then their login email; new accounts start invited without a usable password.
    const [written] = await upsertRecord(trx, 'users', { firstName, lastName, roleId: savedRole.id }, {
      id, userId: user.userId,
    });
    if (!written) throw new InternalServerError('Account save returned no record');

    if (previous) {
      await trx`
        UPDATE user_credentials
        SET email = ${email}, ${updateRowAudit(trx, user.userId)}
        WHERE user_id = ${written.id}
      `;
    } else {
      await trx`
        INSERT INTO user_credentials ${trx({
          userId: written.id,
          email,
          passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
          status: 'invited',
          ...createRowAudit(user.userId),
        })}
      `;
    }

    // 4. Issue an invitation on create, or a replacement when an invited account's email changes.
    const needsInvite = !previous || (previous.status === 'invited' && previous.email !== email);
    const inviteToken = needsInvite ? await replaceInviteToken(trx, written.id) : undefined;

    // 5. Replace program assignments; a new account starts with the submitted list.
    if (!previous || programIds !== undefined) {
      await setAccountProgramAssignments(trx, written.id, {
        saved: previous?.programIds ?? [],
        submitted: programIds ?? [],
      }, user.userId, transactionId);
    }

    // 6. Read and audit the canonical saved account.
    const [saved] = await getAccountRows(trx`u.id = ${written.id}`, trx);
    if (!saved) throw new InternalServerError('Saved account record is unavailable');
    await audit(trx, user.userId, transactionId, 'users', saved.id, previous ? 'UPDATE' : 'INSERT',
      previous ? { ...previous } : null, { ...saved });

    return { previous, saved, inviteToken };
  }).catch(rethrowAccountEmailConflict);

  // 7. Send invitation or email-change mail after commit.
  if (inviteToken) {
    const inviteUrl = `${FRONTEND_URL}/reset-password?token=${inviteToken}`;
    if (previous) await sendInviteEmailChanged(email, firstName, inviteUrl);
    else await sendStaffInvite(email, firstName, inviteUrl);
  } else if (previous && previous.email !== email) {
    await sendEmailChangedOldAddress(previous.email, firstName, email);
    await sendEmailChangedNewAddress(email, firstName);
  }

  return saved;
}

/**
 * Creates youth credentials and a seven-day invitation for an existing profile.
 * Callers authorize the invitation; email failures reject after the account has been saved.
 * @param userId - Existing youth profile receiving login credentials; missing profiles are 404.
 * @param email - Validated invitation address; duplicate accounts or addresses are 409.
 * @param currentUserId - User recorded in the account audit.
 * @returns The invited email and status for the youth profile response.
 * @example inviteYouthAccount(youthId, 'alex@example.org', currentUserId) // { email: 'alex@example.org', status: 'invited' }
 */
export async function inviteYouthAccount(userId: string, email: string, currentUserId: string) {
  // 1. Prepare an invitation token and a password that cannot be used to sign in.
  const transactionId = crypto.randomUUID();
  const unusableHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_MS);
  let firstName!: string;

  await sql.begin(async (tx) => {
    const trx = asTransactionSql(tx);

    // 2. Lock the user until commit so competing account writes wait.
    await lockAccountUser(trx, userId);

    // 3. Require an existing youth profile and read the name for the invitation email.
    const youth = await trx<{ firstName: string }[]>`
      SELECT account_user.first_name
      FROM users account_user
      INNER JOIN youth_profiles profile ON profile.user_id = account_user.id
      WHERE account_user.id = ${userId}
      LIMIT 1
    `;
    if (!youth.length) throw new NotFoundError('Youth profile not found');
    firstName = youth[0].firstName;

    // 4. Reject an existing account for this youth or email address.
    const existingAccount = await trx<{ userId: string }[]>`
      SELECT user_id
      FROM user_credentials
      WHERE user_id = ${userId} OR email = ${email}
      LIMIT 1
    `;
    if (existingAccount.length) throw new ConflictError('This youth or email already has an account');

    // 5. Create credentials with invited status.
    await trx`
      INSERT INTO user_credentials ${trx({
        userId,
        email,
        passwordHash: unusableHash,
        status: 'invited',
        ...createRowAudit(currentUserId),
      })}
    `;

    // 6. Save the invitation token.
    await trx`
      INSERT INTO user_password_reset_tokens (user_id, token_hash, expires_at)
      VALUES (${userId}, ${tokenHash}, ${expiresAt})
    `;

    // 7. Audit the credential creation.
    await audit(trx, currentUserId, transactionId, 'user_credentials', userId, 'INSERT', null, {
      userId,
      email,
      status: 'invited',
    });
  }).catch(error => {
    if (isUniqueViolation(error, 'user_credentials_email_key')
      || isUniqueViolation(error, 'user_credentials_user_id_key')) {
      throw Object.assign(new ConflictError('This youth or email already has an account'), { cause: error });
    }
    throw error;
  });

  // 8. Send the invitation after commit.
  await sendYouthInvite(email, firstName, `${FRONTEND_URL}/reset-password?token=${rawToken}`);
  return { email, status: 'invited' as const };
}

/**
 * Toggles an authorized account between active and inactive and audits the change.
 * Pending invitations are rejected with 409.
 * @param userId - Required account whose status changes.
 * @param user - User whose authority is checked and whose ID is audited.
 * @returns The complete account row with its committed status.
 * @example toggleAccountStatus(activeYouthId, staffUser) // account row with status: 'inactive'
 */
export async function toggleAccountStatus(userId: string, user: AccessTokenPayload) {
  const transactionId = crypto.randomUUID();
  const currentUserId = user.userId;

  let result!: AccountRow;

  await sql.begin(async (tx) => {
    const trx = asTransactionSql(tx);

    // 1. Load the current account status.
    const existingUsers = await trx<(DbRow<Pick<Users, 'id' | 'first_name' | 'last_name'>> & { status: 'invited' | 'active' | 'inactive' })[]>`
      SELECT
        account_user.id,
        account_user.first_name,
        account_user.last_name,

        credentials.status
      FROM users account_user
      INNER JOIN user_roles role ON role.id = account_user.role_id
      INNER JOIN user_credentials credentials ON credentials.user_id = account_user.id
      WHERE account_user.id = ${userId}
      LIMIT 1
    `;
    if (!existingUsers.length) throw new NotFoundError('Staff user not found');

    const existing = existingUsers[0];

    // 2. Reject pending invitations; they must be revoked instead.
    if (existing.status === 'invited') {
      throw new ConflictError('Cannot deactivate a pending invite — use revoke invite instead');
    }

    const newStatus = existing.status === 'active' ? 'inactive' : 'active';

    // 3. Switch between active and inactive.
    await trx`
      UPDATE user_credentials
      SET status = ${newStatus}, ${updateRowAudit(trx, currentUserId)}
      WHERE user_id = ${userId}
    `;

    // 4. Audit the status change.
    await audit(
      trx, currentUserId, transactionId, 'user_credentials', userId, 'UPDATE',
      { userId, status: existing.status },
      { userId, status: newStatus }
    );

    // 5. Load the complete updated account.
    const rows = await getAccountRows(trx`u.id = ${userId}`, trx);
    if (!rows[0]) throw new InternalServerError('Updated account record is unavailable');
    result = rows[0];
  });

  return result;
}

/**
 * Revokes an authorized pending invitation, invalidates its reset links, and audits the deletion.
 * Youth profiles survive credential deletion; employee users are deleted with their dependent records.
 * @param userId - Required invited account; activated accounts are 409.
 * @param user - User whose authority is checked and whose ID is audited.
 * @example revokeAccountInvite(invitedYouthId, staffUser) // removes credentials and preserves the youth profile
 */
export async function revokeAccountInvite(userId: string, user: AccessTokenPayload) {
  const transactionId = crypto.randomUUID();
  const currentUserId = user.userId;

  await sql.begin(async (tx) => {
    const trx = asTransactionSql(tx);

    // 1. Lock the user so activation and revocation cannot overlap.
    await lockAccountUser(trx, userId);

    // 2. Load the account's current invitation status.
    const existingUsers = await trx<(DbRow<Pick<Users, 'id' | 'first_name' | 'last_name'>> & { role: UserRole; status: 'invited' | 'active' | 'inactive' })[]>`
      SELECT
        account_user.id,
        account_user.first_name,
        account_user.last_name,

        role.name AS role,
        credentials.status
      FROM users account_user
      INNER JOIN user_roles role ON role.id = account_user.role_id
      INNER JOIN user_credentials credentials ON credentials.user_id = account_user.id
      WHERE account_user.id = ${userId}
      LIMIT 1
    `;
    if (!existingUsers.length) throw new NotFoundError('Staff user not found');

    // 3. Reject accounts that have already activated.
    if (existingUsers[0].status !== 'invited') {
      throw new ConflictError('This user has already activated their account — use deactivate instead');
    }

    const existing = existingUsers[0];

    // 4. Audit the invitation removal.
    await audit(
      trx, currentUserId, transactionId, 'users', userId, 'DELETE',
      { id: existing.id, firstName: existing.firstName, lastName: existing.lastName, status: existing.status },
      null
    );

    // 5. Invalidate every invitation and password-reset link.
    await trx`
      DELETE
      FROM user_password_reset_tokens
      WHERE user_id = ${userId}
    `;

    // 6. Remove youth credentials or the employee user created for the invitation.
    if (existing.role === 'youth') {
      await trx`
        DELETE
        FROM user_credentials
        WHERE user_id = ${userId}
      `;
    } else {
      await trx`
        DELETE
        FROM users
        WHERE id = ${userId}
      `;
    }
  });
}

/**
 * Locks the surviving user row until the transaction ends, serializing invitation and reset changes.
 * Lock before validating credential state for a write or locking reset tokens; youth credential deletion keeps this row.
 * @param trx - Existing transaction containing the complete credential/token operation.
 * @param userId - User whose invitation or password-reset state will be checked or changed.
 * @returns Whether the user still exists; missing users acquire no lock.
 * @example await lockAccountUser(trx, youthId) // blocks a competing activation until commit
 */
export async function lockAccountUser(trx: typeof sql, userId: string): Promise<boolean> {
  // 1. Hold the user row lock until the caller's transaction ends.
  const users = await trx<{ id: string }[]>`
    SELECT id
    FROM users
    WHERE id = ${userId}
    FOR UPDATE
  `;
  return users.length > 0;
}

/**
 * Replaces an invited account's unused invitation links with one new seven-day token.
 * @param trx - Transaction that owns the account save.
 * @param userId - Account receiving the invitation.
 * @returns The raw token for the invitation URL; only its hash is stored.
 * @example const token = await replaceInviteToken(trx, staffId) // 64-character hex token
 */
async function replaceInviteToken(trx: typeof sql, userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_MS);

  await trx`
    DELETE
    FROM user_password_reset_tokens
    WHERE user_id = ${userId} AND used_at IS NULL
  `;
  await trx`
    INSERT INTO user_password_reset_tokens (user_id, token_hash, expires_at)
    VALUES (${userId}, ${tokenHash}, ${expiresAt})
  `;
  return rawToken;
}

/**
 * Replaces account program assignments inside the caller transaction, auditing each added or removed
 * assignment; unavailable selections are 409.
 * @param trx - Transaction that rolls back the replacement if validation fails.
 * @param userId - Account whose assignments change.
 * @param programIds - Saved and submitted distinct program IDs; an empty submission clears assignments.
 * @param currentUserId - User recorded on the assignment rows and audits.
 * @param transactionId - Audit group shared with the account save.
 * @example await setAccountProgramAssignments(trx, staffId, { saved: [a], submitted: [b] }, adminId, transactionId)
 */
async function setAccountProgramAssignments(
  trx: typeof sql,
  userId: string,
  programIds: { saved: string[]; submitted: string[] },
  currentUserId: string,
  transactionId: string,
) {
  // 1. Require every selected program to exist.
  if (programIds.submitted.length) {
    const assignablePrograms = await trx<{ id: string }[]>`
      SELECT id
      FROM programs
      WHERE id = ANY(${trx.array(programIds.submitted)}::uuid[])
    `;
    if (assignablePrograms.length !== programIds.submitted.length) {
      throw new ConflictError('One or more selected programs cannot be assigned');
    }
  }

  // 2. Remove deselected assignments and add new ones.
  const removed = programIds.saved.filter(programId => !programIds.submitted.includes(programId));
  const added = programIds.submitted.filter(programId => !programIds.saved.includes(programId));
  if (removed.length) {
    await trx`
      DELETE
      FROM user_program_assignments
      WHERE user_id = ${userId} AND program_id = ANY(${trx.array(removed)}::uuid[])
    `;
  }
  if (added.length) {
    await trx`
      INSERT INTO user_program_assignments ${trx(added.map(programId => ({
        userId,
        programId,
        ...createRowAudit(currentUserId),
      })))}
    `;
  }

  // 3. Audit each assignment change under the account's ID.
  for (const programId of removed) {
    await audit(trx, currentUserId, transactionId, 'user_program_assignments', userId, 'DELETE', { userId, programId }, null);
  }
  for (const programId of added) {
    await audit(trx, currentUserId, transactionId, 'user_program_assignments', userId, 'INSERT', null, { userId, programId });
  }
}

/**
 * Translates the account email constraint to a contextual 409, preserving its cause.
 * Other failures are rethrown unchanged.
 * @param error - Rejection from an account transaction.
 * @example rethrowAccountEmailConflict(new Error('offline')) // rethrows that same error
 */
function rethrowAccountEmailConflict(error: unknown): never {
  if (isUniqueViolation(error, 'user_credentials_email_key')) {
    throw Object.assign(new ConflictError('A user with this email already exists'), { cause: error });
  }
  throw error;
}
