import { sql, type QuerySql } from '../db/client.ts';
import { ForbiddenError, NotFoundError } from '../errors.ts';
import type { SessionUser, Permission } from '../types/auth.ts';

type SqlFragment = ReturnType<typeof sql>;

export type StaffPermission = 'read:staff';

/**
 * Restricts rows to staff visible to the user: administrators see everyone; others see
 * themselves and staff sharing one of their youth programs. Internal programs don't count, because
 * everyone can be assigned to them.
 * @param user - Signed-in user whose role and assignments define visibility.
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

/**
 * Restricts writes to the user's own rows, or every row for administrators, when the user holds the permission.
 * @param user - Signed-in user.
 * @param permission - Write permission the feature requires.
 * @param staffId - SQL expression identifying the row's staff member.
 * @example sql`WHERE ${staffWriteScope(user, 'write:tasks', sql`task.staff_id`)}`
 */
export function staffWriteScope(user: SessionUser, permission: Permission, staffId: SqlFragment) {
  if (!user.permissions.includes(permission)) return sql`FALSE`;
  return user.role === 'admin' ? sql`TRUE` : sql`${staffId} = ${user.userId}`;
}

/**
 * Rejects staff targets other than the user unless the user is an administrator holding the permission.
 * @param user - Signed-in user.
 * @param permission - Write permission the feature requires.
 * @param staffId - Staff member the write targets.
 * @param message - 403 message naming the feature.
 * @example assertSelfOrAdmin(user, 'write:hours', staffId, 'Staff can only manage their own logged hours')
 */
export function assertSelfOrAdmin(user: SessionUser, permission: Permission, staffId: string, message: string) {
  if (!user.permissions.includes(permission) || (user.role !== 'admin' && user.userId !== staffId)) {
    throw new ForbiddenError(message);
  }
}

/**
 * Checks the staff member chosen on a save is an active staff account. A record keeps its saved
 * staff member even after their account is deactivated.
 * @param staffId - Submitted staff member.
 * @param savedStaffId - The record's current staff member; undefined when creating.
 * @param query - The save's open transaction.
 * @example await assertStaffChoice(input.staffId, previous?.staffId, trx) // 404 for a newly chosen inactive account
 */
export async function assertStaffChoice(
  staffId: string,
  savedStaffId: string | undefined,
  query: QuerySql,
): Promise<void> {
  if (staffId === savedStaffId) return;

  const rows = await query<{ id: string }[]>`
    SELECT
      staff.id
    FROM users staff
    INNER JOIN user_roles role ON role.id = staff.role_id
    INNER JOIN user_credentials credentials ON credentials.user_id = staff.id
    WHERE staff.id = ${staffId}
      AND role.name IN ('admin', 'project_manager', 'staff')
      AND credentials.status = 'active'
    LIMIT 1
  `;
  if (!rows.length) throw new NotFoundError('Staff member not found');
}
