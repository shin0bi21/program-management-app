import { sql } from '../../../../common/db/client.ts';
import { ForbiddenError } from '../../../../common/errors.ts';
import { programAccessScope } from '../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload, Permission } from '../../../../common/types/auth.ts';
import type { ProgramReference, ProgramReferenceQuery } from '../contracts/referenceData.schemas.ts';

const programLabelPermissions: readonly Permission[] = [
  'read:programs', 'write:programs', 'read:sessions', 'read:tasks', 'read:hours',
  'read:youth_profiles', 'read:outreach', 'read:accounts', 'write:accounts',
];

/**
 * Loads program titles under the requested assignment and program-type filters.
 * @param user - Signed-in account whose permissions and program assignments apply.
 * @param query - Assignment scope and whether to include internal programs.
 * @example getProgramReferenceData(user, { scope: 'assigned', includeInternal: false })
 */
export function getProgramReferenceData(user: AccessTokenPayload, { scope, includeInternal }: ProgramReferenceQuery) {
  if (scope === undefined && !user.permissions.some(permission => programLabelPermissions.includes(permission))) {
    throw new ForbiddenError('Insufficient permissions');
  }
  if (includeInternal && !user.permissions.some(permission => permission === 'read:hours' || permission === 'read:tasks')) {
    throw new ForbiddenError('Insufficient permissions');
  }

  return sql<ProgramReference[]>`
    SELECT program.id, program.title
    FROM programs program
    WHERE ${includeInternal ? sql`TRUE` : sql`program.type = 'youth'`}
      AND ${scope === 'assigned' ? programAccessScope(user, sql`program.id`) : sql`TRUE`}
    ORDER BY program.title, program.id
  `;
}
