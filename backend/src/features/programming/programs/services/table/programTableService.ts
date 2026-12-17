import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { ProgramListQuery } from '../../../../../contracts/programming/programs/program.schemas.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { getProgramRows } from '../programRowQuery.ts';
import { buildProgramFilters } from '../programRowQuery.ts';

/**
 * Lists programs matching the selected scope.
 * @param user - User requesting the programs.
 * @param filterValues - Validated scope, sort, and pagination options.
 * @returns A page of matching programs.
 * @example getProgramTableData(user, filterValues) // { rows, nextCursor }
 */
export function getProgramTableData(user: AccessTokenPayload, filterValues: ProgramListQuery) {
  // 1. Find matching programs.
  const appliedFilters = buildProgramFilters(user, filterValues);
  const rowsQuery = getProgramRows(appliedFilters);

  // 2. Choose the program order.
  const sortValue = {
    title: sql`LOWER("row".title)`,
  }[filterValues.sort];

  // 3. Return the requested page.
  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
