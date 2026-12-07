import { sql } from '../../../common/db/client';
import { ForbiddenError } from '../../../common/errors';
import { programAccessScope } from '../../../common/policies/program.policies';
import type { AccessTokenPayload, Permission } from '../../../common/types/auth';

const programLabelPermissions: readonly Permission[] = [
  'read:programs', 'write:programs', 'read:sessions', 'read:tasks', 'read:hours',
  'read:youth_profiles', 'read:outreach', 'read:accounts', 'write:accounts',
];

export function getProgramReferenceData(user: AccessTokenPayload, assignedOnly = false, includeInternal = false) {
  if (!assignedOnly && !user.permissions.some(permission => programLabelPermissions.includes(permission))) {
    throw new ForbiddenError('Insufficient permissions');
  }
  if (includeInternal && !user.permissions.some(permission => permission === 'read:hours' || permission === 'read:tasks')) {
    throw new ForbiddenError('Insufficient permissions');
  }

  return sql<Array<{ id: string; title: string }>>`
    SELECT program.id, program.title
    FROM programs program
    WHERE ${includeInternal ? sql`TRUE` : sql`program.type = 'youth'`}
      AND ${assignedOnly ? programAccessScope(user, sql`program.id`) : sql`TRUE`}
    ORDER BY program.title, program.id
  `;
}
