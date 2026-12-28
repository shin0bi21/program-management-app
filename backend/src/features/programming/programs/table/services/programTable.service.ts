import { sql } from '../../../../../common/db/client.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { getProgramRows } from '../../common/services/program.service.ts';
import type { ProgramTableQuery } from '../contracts/programTable.schemas.ts';

/**
 * Lists programs matching the selected scope.
 * @param user - User requesting the programs.
 * @param filterValues - Validated scope, sort, and pagination options.
 * @returns A page of matching programs.
 * @example getProgramTableData(user, filterValues) // { rows, nextCursor }
 */
export function getProgramTableData(user: AccessTokenPayload, filterValues: ProgramTableQuery) {
  // 1. Find matching programs.
  const appliedFilters = filterValues.scope === 'assigned'
    ? programAccessScope(user, sql`p.id`)
    : sql`TRUE`;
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
