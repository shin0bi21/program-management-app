import { sql } from '../../../common/db/client.ts';
import { ForbiddenError } from '../../../common/errors.ts';
import { programAccessScope } from '../../../common/policies/program.policies.ts';
import type { AccessTokenPayload, Permission } from '../../../common/types/auth.ts';
import type { ProgramReference } from '../../../contracts/referenceData/referenceData.schemas.ts';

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

  return sql<ProgramReference[]>`
    SELECT program.id, program.title
    FROM programs program
    WHERE ${includeInternal ? sql`TRUE` : sql`program.type = 'youth'`}
      AND ${assignedOnly ? programAccessScope(user, sql`program.id`) : sql`TRUE`}
    ORDER BY program.title, program.id
  `;
}
