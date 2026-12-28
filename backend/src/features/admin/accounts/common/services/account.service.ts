import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { transaction, setRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import { referenceLabel } from '../../../../../common/services/referenceOptions.ts';
import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import {
  ACCOUNT_ROLE_OPTIONS,
  ACCOUNT_STATUS_OPTIONS,
  staffRoleSchema,
  type Account,
  type AccountFilters,
  type SetAccountInput,
  type SetAccountStatusInput,
} from '../contracts/account.schemas.ts';
import { sendStaffInvite, sendYouthInvite, sendInviteEmailChanged, sendEmailChangedOldAddress, sendEmailChangedNewAddress } from '../../../../../common/utils/emailService.ts';
import { ConflictError, NotFoundError, InternalServerError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { accountRoleScope, assertAccountCreationAccess, assertAccountRoleAccess } from '../policies/account.policies.ts';
import { requireEnv } from '../../../../../common/utils/env.ts';

const ACCOUNT_TABLE = 'users';
const ACCOUNT_NOT_FOUND = 'Account not found';
const ACCOUNT_CONSTRAINTS: ConstraintErrors = {
  user_credentials_email_key: 'A user with this email already exists',
  user_credentials_user_id_key: 'A user account with this youth profile already exists',
};

const FRONTEND_URL = requireEnv('FRONTEND_URL');
const INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Creates an invited employee account or replaces an existing one.
 * Access is checked against the locked account's stored role. Invitation and email-change mail is
 * awaited after commit, so delivery failures reject after the account has been saved.
 * @param data - Validated employee fields; an omitted role saves staff. Omitted programIds keeps the
 * saved assignments on update; an empty list clears them.
 * @param user - Signed-in user whose authority is checked and who is recorded on the save.
 * @param id - Existing employee account to replace; omit to create. Unknown IDs are 404.
 * @returns The saved account, including its role, status, and ordered program IDs.
 * @example setAccount({ firstName: 'Alex', lastName: 'Lee', email: 'alex@example.org' }, admin) // invited staff account
 */
export async function setAccount(data: SetAccountInput, user: AccessTokenPayload, id?: string): Promise<Account> {
  const { firstName, lastName, email, role = 'staff', programIds } = data;

  // Set during the save; they decide which email to send after commit.
  let previous: Account | undefined;
  let inviteToken: string | undefined;

  const saved = await transaction(user.userId, async trx => {
    if (id) previous = await lockAccount(trx, id);

    // 1. Check that the user may manage the account's saved role and the requested role.
    if (previous) assertAccountRoleAccess(user, previous.role);
    assertAccountCreationAccess(user, role);
    if (previous && !staffRoleSchema.safeParse(previous.role).success) throw new NotFoundError('Staff user not found');

    // 2. Resolve the requested role.
    const [savedRole] = await trx<{ id: string }[]>`SELECT id FROM user_roles WHERE name = ${role}`;
    if (!savedRole) throw new InternalServerError(`Required role '${role}' is not configured`);

    // 3. Save the employee, then their login email; new accounts start invited without a usable password.
    const row = await setRow(trx, ACCOUNT_TABLE, { firstName, lastName, roleId: savedRole.id }, id);

    if (previous) {
      await trx`
        UPDATE user_credentials
        SET email = ${email}
        WHERE user_id = ${row.id}
      `;
    } else {
      await trx`
        INSERT INTO user_credentials ${trx({
          userId: row.id,
          email,
          passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
          status: 'invited',
        })}
      `;
    }

    // 4. Issue an invitation on create, or a replacement when an invited account's email changes.
    const needsInvite = !previous || (previous.status === 'invited' && previous.email !== email);
    if (needsInvite) inviteToken = await replaceInviteToken(trx, row.id);

    // 5. Replace program assignments when the request includes them; a new account always gets the submitted list.
    if (!previous || programIds !== undefined) {
      await setAccountProgramAssignments(trx, row.id, {
        saved: previous?.programIds ?? [],
        submitted: programIds ?? [],
      });
    }

    return validateRow(await getAccountRows(trx`u.id = ${row.id}`, trx), ACCOUNT_TABLE);
  }, ACCOUNT_CONSTRAINTS);

  // Send invitation or email-change mail after commit.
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
 * @param currentUserId - User recorded on the new credentials.
 * @returns The invited email and status for the youth profile response.
 * @example inviteYouthAccount(youthId, 'alex@example.org', currentUserId) // { email: 'alex@example.org', status: 'invited' }
 */
export async function inviteYouthAccount(userId: string, email: string, currentUserId: string) {
  // 1. Prepare an invitation token and a password that cannot be used to sign in.
  const unusableHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_MS);
  let firstName!: string;

  await transaction(currentUserId, async trx => {
    // 2. Lock the user until commit so competing account writes wait.
    await lockAccountUser(trx, userId);

    // 3. Require an existing youth profile and read the name for the invitation email.
    const [youth] = await trx<{ firstName: string }[]>`
      SELECT account_user.first_name
      FROM users account_user
      INNER JOIN youth_profiles profile ON profile.user_id = account_user.id
      WHERE account_user.id = ${userId}
      LIMIT 1
    `;
    if (!youth) throw new NotFoundError('Youth profile not found');
    firstName = youth.firstName;

    // 4. Create credentials with invited status; unique keys reject an existing account for this youth or email.
    await trx`
      INSERT INTO user_credentials ${trx({
        userId,
        email,
        passwordHash: unusableHash,
        status: 'invited',
      })}
    `;

    // 5. Save the invitation token.
    await trx`
      INSERT INTO user_password_reset_tokens (user_id, token_hash, expires_at)
      VALUES (${userId}, ${tokenHash}, ${expiresAt})
    `;
  }, ACCOUNT_CONSTRAINTS);

  // 6. Send the invitation after commit.
  await sendYouthInvite(email, firstName, `${FRONTEND_URL}/reset-password?token=${rawToken}`);
  return { email, status: 'invited' as const };
}

/**
 * Sets an account's login access to the requested status.
 * Access is checked against the locked account's stored role; pending invitations are rejected with 409,
 * and requesting the saved status changes nothing.
 * @param id - Required account whose status changes; unknown IDs are 404.
 * @param status - Login access to apply.
 * @param user - Signed-in user whose authority is checked and who is recorded on the change.
 * @returns The complete account row with its committed status.
 * @example setAccountStatus(activeYouthId, 'inactive', staffUser) // account row with status: 'inactive'
 */
export async function setAccountStatus(id: string, status: SetAccountStatusInput['status'], user: AccessTokenPayload) {
  return transaction(user.userId, async trx => {
    const previous = await lockAccount(trx, id);

    // 1. Check that the user may manage the account, and reject pending invitations; they must be revoked instead.
    assertAccountRoleAccess(user, previous.role);
    if (previous.status === 'invited') {
      throw new ConflictError('Cannot change the status of a pending invite — use revoke invite instead');
    }

    // 2. Save the requested status.
    await trx`
      UPDATE user_credentials
      SET status = ${status}
      WHERE user_id = ${id}
    `;

    return validateRow(await getAccountRows(trx`u.id = ${id}`, trx), ACCOUNT_TABLE);
  });
}

/**
 * Revokes a pending invitation and invalidates its reset links.
 * Access is checked against the locked account's stored role. Youth profiles survive credential deletion;
 * employee users are deleted with their dependent records.
 * @param id - Required invited account; unknown IDs are 404 and activated accounts are 409.
 * @param user - Signed-in user whose authority is checked and who is recorded on the deletion.
 * @example revokeAccountInvite(invitedYouthId, staffUser) // removes credentials and preserves the youth profile
 */
export async function revokeAccountInvite(id: string, user: AccessTokenPayload) {
  await transaction(user.userId, async trx => {
    const previous = await lockAccount(trx, id);

    // 1. Check that the user may manage the account, and reject accounts that have already activated.
    assertAccountRoleAccess(user, previous.role);
    if (previous.status !== 'invited') {
      throw new ConflictError('This user has already activated their account — use deactivate instead');
    }

    // 2. Invalidate every invitation and password-reset link.
    await trx`
      DELETE
      FROM user_password_reset_tokens
      WHERE user_id = ${id}
    `;

    // 3. Remove youth credentials or the employee user created for the invitation.
    if (previous.role === 'youth') {
      await trx`
        DELETE
        FROM user_credentials
        WHERE user_id = ${id}
      `;
    } else {
      await deleteRow(trx, ACCOUNT_TABLE, id);
    }
  });
}

/**
 * Locks and reads one account; missing rows are 404.
 * @example const account = await lockAccount(trx, id)
 */
function lockAccount(trx: TransactionSql, id: string) {
  return lockRow(trx, ACCOUNT_TABLE, id, () => getAccountRows(trx`u.id = ${id}`, trx), ACCOUNT_NOT_FOUND);
}

/**
 * Locks the surviving user row until the transaction ends, serializing invitation and reset changes.
 * Lock before validating credential state for a write or locking reset tokens; youth credential deletion keeps this row.
 * @param trx - Existing transaction containing the complete credential/token operation.
 * @param userId - User whose invitation or password-reset state will be checked or changed.
 * @returns Whether the user still exists; missing users acquire no lock.
 * @example await lockAccountUser(trx, youthId) // blocks a competing activation until commit
 */
export async function lockAccountUser(trx: TransactionSql, userId: string): Promise<boolean> {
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
async function replaceInviteToken(trx: TransactionSql, userId: string): Promise<string> {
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
 * Replaces account program assignments in the caller's transaction.
 * @param trx - Transaction that rolls back the replacement if a write fails.
 * @param userId - Account whose assignments change.
 * @param programIds - Saved and submitted distinct program IDs; an empty submission clears assignments.
 * @example await setAccountProgramAssignments(trx, staffId, { saved: [a], submitted: [b] })
 */
async function setAccountProgramAssignments(
  trx: TransactionSql,
  userId: string,
  programIds: { saved: string[]; submitted: string[] },
) {
  // Remove deselected assignments and add new ones.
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
      })))}
    `;
  }
}

const roleLabel = referenceLabel(ACCOUNT_ROLE_OPTIONS, sql`ur.name`);
const statusLabel = referenceLabel(ACCOUNT_STATUS_OPTIONS, sql`uc.status`);

const accountRowColumns = sql`
  u.id,
  u.first_name,
  u.last_name,
  u.created_at,

  uc.email,
  uc.status,
  ${statusLabel} AS status_label,

  ur.name AS role,
  ${roleLabel} AS role_label,

  ARRAY(
    SELECT assignment.program_id
    FROM user_program_assignments assignment
    WHERE assignment.user_id = u.id
    ORDER BY assignment.program_id
  ) AS program_ids
`;

const accountRowFrom = sql`
  FROM users u
  INNER JOIN user_credentials uc ON uc.user_id = u.id
  INNER JOIN user_roles ur ON ur.id = u.role_id
`;

/**
 * Builds rows for table and calendar items.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @example getAccountRows(appliedFilters, trx)
 */
export function getAccountRows(appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  return query<Account[]>`
    SELECT ${accountRowColumns}
    ${accountRowFrom}
    WHERE ${appliedFilters}
  `;
}

/**
 * Builds filters for table and calendar items.
 * @param user - User whose role limits visible accounts.
 * @param filterValues - Validated role, status, and search selections.
 * @example buildAccountFilters(user, filterValues) // scoped account filters
 */
export function buildAccountFilters(user: AccessTokenPayload, filterValues: AccountFilters) {
  // 1. Collect the selected filters.
  const filters = [];
  if (filterValues.roles.length) {
    filters.push(sql`ur.name = ANY(${sql.array(filterValues.roles)}::text[])`);
  }
  if (filterValues.statuses.length) {
    filters.push(sql`uc.status = ANY(${sql.array(filterValues.statuses)}::account_status[])`);
  }
  if (filterValues.search) {
    const search = normalizeSearch(filterValues.search);
    filters.push(sql`CONCAT_WS(' ', u.first_name, u.last_name, uc.email) ILIKE ${search} ESCAPE '\\'`);
  }

  // 2. Apply the filters within account access.
  let appliedFilters = accountRoleScope(user, sql`ur.name`);
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }
  return appliedFilters;
}
