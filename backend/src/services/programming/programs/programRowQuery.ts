import { sql } from '../../../db/client';
import type { Programs } from '../../../types/database';
import type { DbRow } from '../../../types/db';

export type ProgramRow = DbRow<Pick<Programs,
  'id' | 'title' | 'min_age' | 'max_age' | 'enrollment_required' | 'description'
  | 'default_day_of_week' | 'default_start_time' | 'default_end_time'
>> & { type: 'youth' | 'internal' };

export type YouthProgramRow = ProgramRow & {
  type: 'youth';
  enrollmentRequired: NonNullable<ProgramRow['enrollmentRequired']>;
};

export const programRowColumns = sql`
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
