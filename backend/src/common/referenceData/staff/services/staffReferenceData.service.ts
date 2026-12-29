import { sql } from '../../../db/client.ts';
import { staffWriteScope, staffReadScope } from '../../../policies/staff.policies.ts';
import type { SessionUser } from '../../../types/auth.ts';
import type { StaffReference, StaffReferenceFeature } from '../contracts/staffReferenceData.schemas.ts';

/**
 * Lists active staff: everyone, or only those whose records the user can see in one feature.
 * @param user - Signed-in user whose visibility and write access apply.
 * @param feature - Limits the list to visible staff and sets `writable`; omit to list everyone as not writable.
 * @example getStaffReferenceData(user) // every active staff member
 * @example getStaffReferenceData(user, 'hours') // visible staff, writable where the user can log hours
 */
export function getStaffReferenceData(user: SessionUser, feature?: StaffReferenceFeature) {
  return sql<StaffReference[]>`
    SELECT
      staff.id,
      staff.first_name,
      staff.last_name,

      role.name AS role,

      ${feature ? staffWriteScope(user, `write:${feature}`, sql`staff.id`) : sql`FALSE`} AS writable
    FROM users staff
    INNER JOIN user_roles role ON role.id = staff.role_id
    INNER JOIN user_credentials credentials ON credentials.user_id = staff.id
    WHERE role.name IN ('admin', 'staff') AND credentials.status = 'active'
      AND ${feature ? staffReadScope(user, sql`staff.id`) : sql`TRUE`}
    ORDER BY staff.first_name, staff.last_name, staff.id
  `;
}
