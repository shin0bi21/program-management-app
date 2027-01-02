import { sql } from '../../../db/client.ts';
import { hasAccess } from '../../../contracts/access.schemas.ts';
import { ForbiddenError } from '../../../errors.ts';
import { programAccessScope } from '../../../policies/program.policies.ts';
import type { SessionUser } from '../../../types/auth.ts';
import type { ProgramReference, ProgramReferenceQuery } from '../contracts/programReferenceData.schemas.ts';

/**
 * Loads program titles under the requested assignment and program-type filters.
 * Anyone may read their own assigned programs; reading the rest requires staff access.
 * @param user - Signed-in account whose role and program assignments apply.
 * @param query - Assignment scope and whether to include internal programs.
 * @example getProgramReferenceData(user, { scope: 'assigned', includeInternal: false })
 */
export function getProgramReferenceData(user: SessionUser, { scope, includeInternal }: ProgramReferenceQuery) {
  if (scope === undefined && !hasAccess(user.role, 'staff')) {
    throw new ForbiddenError('Your role does not have access');
  }

  return sql<ProgramReference[]>`
    SELECT program.id, program.title
    FROM programs program
    WHERE ${includeInternal ? sql`TRUE` : sql`program.type = 'youth'`}
      AND ${scope === 'assigned' ? programAccessScope(user, sql`program.id`) : sql`TRUE`}
    ORDER BY program.title, program.id
  `;
}
