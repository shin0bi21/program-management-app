import { sql } from '../../../common/db/client.ts';
import { ForbiddenError } from '../../../common/errors.ts';
import { staffWriteScope, staffReadScope } from '../../../common/policies/staff.policies.ts';
import type { AccessTokenPayload } from '../../../common/types/auth.ts';
import type { StaffReferenceFeature } from '../../../contracts/referenceData/referenceData.schemas.ts';

/**
 * Lists active staff visible to the user with feature-specific write access.
 * @param user - Signed-in user who must have the feature's read permission.
 * @param feature - Tasks or Hours policy used to determine writability.
 * @example getStaffReferenceData(user, 'hours') // readable staff with Hours capabilities
 */
export function getStaffReferenceData(user: AccessTokenPayload, feature: StaffReferenceFeature) {
  // 1. Require read access and derive write access for the requested feature.
  if (!user.permissions.includes(feature === 'tasks' ? 'read:tasks' : 'read:hours')) {
    throw new ForbiddenError('Insufficient permissions');
  }

  const writable = feature === 'tasks'
    ? staffWriteScope(user, 'write:tasks', sql`staff.id`)
    : staffWriteScope(user, 'write:hours', sql`staff.id`);

  // 2. Load active staff within the shared visibility policy.
  return sql<Array<{ id: string; firstName: string; lastName: string; role: string; name: string; writable: boolean }>>`
    SELECT
      staff.id,
      staff.first_name,
      staff.last_name,

      role.name AS role,

      CONCAT(staff.first_name, ' ', staff.last_name) AS name,
      (${writable}) AS writable
    FROM users staff
    INNER JOIN user_roles role ON role.id = staff.role_id
    INNER JOIN user_credentials credentials ON credentials.user_id = staff.id
    WHERE role.name IN ('admin', 'project_manager', 'staff') AND credentials.status = 'active'
      AND ${staffReadScope(user, sql`staff.id`)}
    ORDER BY staff.first_name, staff.last_name, staff.id
  `;
}
