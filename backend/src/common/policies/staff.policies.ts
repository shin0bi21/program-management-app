import { sql, type QuerySql, type SqlFragment } from '../db/client.ts';
import { ForbiddenError, NotFoundError } from '../errors.ts';
import type { SessionUser, Permission } from '../types/auth.ts';

export type StaffPermission = 'read:staff';

// Access policies, read: SQL conditions on saved rows, limiting which ones a user sees.

/**
 * Limits rows to staff the user can see: themselves and anyone sharing one of their youth programs.
 * Administrators see everyone. Internal programs don't count, because everyone can be assigned to them.
 * @param staffId - SQL expression identifying the row's staff member.
 * @example sql`WHERE ${staffReadScope(user, sql`task.staff_id`)}`
 */
export function staffReadScope(user: SessionUser, staffId: SqlFragment) {
  if (user.role === 'admin') return sql`TRUE`;

  return sql`(
    ${staffId} = ${user.userId}
    OR EXISTS (
      SELECT 1
      FROM user_program_assignments user_program
      INNER JOIN user_program_assignments staff_program
        ON staff_program.program_id = user_program.program_id
      INNER JOIN programs shared_program ON shared_program.id = user_program.program_id
      WHERE user_program.user_id = ${user.userId}
        AND staff_program.user_id = ${staffId}
        AND shared_program.type = 'youth'
    )
  )`;
}

// Access policies, write: SQL conditions on saved rows, limiting which ones a user can change.

/**
 * Limits rows to those the user can change: their own, or everyone's for administrators.
 * Users without the permission can change none, so read-only users get `writable: false`.
 * @param permission - Write permission the feature requires.
 * @param staffId - SQL expression identifying the row's staff member.
 * @example sql`WHERE ${staffWriteScope(user, 'write:tasks', sql`task.staff_id`)}`
 */
export function staffWriteScope(user: SessionUser, permission: Permission, staffId: SqlFragment) {
  if (!user.permissions.includes(permission)) return sql`FALSE`;
  if (user.role === 'admin') return sql`TRUE`;

  return sql`${staffId} = ${user.userId}`;
}

// Save policies: check newly chosen values, inside the save.

/**
 * Checks that the user can save a record for a newly chosen staff member, and that the account is active.
 * Staff save records only for themselves; administrators save for anyone.
 * A record keeps its saved staff member even after their account is deactivated.
 * @param staffId - Submitted staff member.
 * @param savedStaffId - The record's current staff member; undefined when creating.
 * @param query - The save's open transaction.
 * @example await assertStaffChoice(user, input.staffId, previous?.staffId, trx) // 403 for a coworker, 404 for an inactive account
 */
export async function assertStaffChoice(
  user: SessionUser,
  staffId: string,
  savedStaffId: string | undefined,
  query: QuerySql,
) {
  if (staffId === savedStaffId) return;
  if (user.role !== 'admin' && staffId !== user.userId) {
    throw new ForbiddenError('Staff can only manage their own records');
  }

  const staff = await query`
    SELECT 1
    FROM users staff
    INNER JOIN user_roles role ON role.id = staff.role_id
    INNER JOIN user_credentials credentials ON credentials.user_id = staff.id
    WHERE staff.id = ${staffId}
      AND role.name IN ('admin', 'staff')
      AND credentials.status = 'active'
    LIMIT 1
  `;
  if (!staff.length) throw new NotFoundError('Staff member not found');
}
