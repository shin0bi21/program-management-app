import { sql } from '../../../../common/db/client.ts';
import { programAccessScope } from '../../../../common/policies/program.policies.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { Programs } from '../../../../common/types/database.ts';
import type { DbRow } from '../../../../common/types/db.ts';
import type { ProgramListQuery } from '../../../../contracts/programming/programs/program.schemas.ts';

export type ProgramRow = DbRow<Pick<Programs,
  'id' | 'title' | 'min_age' | 'max_age' | 'enrollment_required' | 'description'
  | 'default_day_of_week' | 'default_start_time' | 'default_end_time'
>> & { type: 'youth' | 'internal' };

export type YouthProgramRow = ProgramRow & {
  type: 'youth';
  enrollmentRequired: NonNullable<ProgramRow['enrollmentRequired']>;
};

const programRowColumns = sql`
  p.id,
  p.title,
  p.type,
  p.min_age,
  p.max_age,
  p.enrollment_required,
  p.description,
  p.default_day_of_week,
  to_char(p.default_start_time, 'HH24:MI') AS default_start_time,
  to_char(p.default_end_time, 'HH24:MI') AS default_end_time
`;

/**
 * Builds complete program rows in the scope supplied by the caller.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @example getProgramRows(appliedFilters, trx)
 */
export function getProgramRows(appliedFilters = sql`TRUE`, query = sql) {
  return query<ProgramRow[]>`
    SELECT ${programRowColumns}
    FROM programs p
    WHERE ${appliedFilters}
  `;
}

/**
 * Scopes the Programs table across all program types.
 * @param user - User whose assignments limit assigned-program reads.
 * @param filterValues - Validated discovery scope; route permissions govern all-program reads.
 * @example buildProgramFilters(user, filterValues) // accessible program scope
 */
export function buildProgramFilters(user: AccessTokenPayload, filterValues: ProgramListQuery) {
  // 1. Apply the selected program scope.
  if (filterValues.scope === 'assigned') {
    return programAccessScope(user, sql`p.id`);
  }
  return sql`TRUE`;
}
