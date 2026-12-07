import { sql } from '../../../../../common/db/client';
import type { AccessTokenPayload } from '../../../../../common/types/auth';
import type { ProgramListQuery } from '../../program.schemas';
import { paginateQuery } from '../../../../../common/services/cursorPagination';
import { getProgramRows } from '../programRowQuery';
import { buildProgramFilters } from '../programRowQuery';

/**
 * Lists programs matching the selected scope.
 * @param user - User requesting the programs.
 * @param filterValues - Validated scope and pagination options.
 * @returns A page of matching programs.
 * @example getProgramTableData(user, filterValues) // { rows, nextCursor }
 */
export function getProgramTableData(user: AccessTokenPayload, filterValues: ProgramListQuery) {
  // 1. Find matching programs.
  const appliedFilters = buildProgramFilters(user, filterValues);
  const rowsQuery = getProgramRows(appliedFilters);

  // 2. Return the requested page.
  return paginateQuery(rowsQuery, {
    sortValue: sql`LOWER("row".title)`,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
