import { sql, type QuerySql } from '../../common/db/client.ts';
import { NotFoundError } from '../../common/errors.ts';

/**
 * Requires an active staff account for logged time or task assignment.
 * @param staffId - Staff member to check; unavailable accounts raise 404.
 * @param query - Database connection or existing write transaction.
 * @example assertStaffActive(staffId) // throws for inactive accounts
 */
export async function assertStaffActive(staffId: string, query: QuerySql = sql) {
  // 1. Check that the staff account is active.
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
