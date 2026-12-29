import { sql } from '../../../../../common/db/client.ts';
import { programAccessScope } from '../../../../../common/policies/program.policies.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { getProgramRows } from '../../common/services/program.service.ts';
import type { ProgramTableQuery } from '../contracts/programTable.schemas.ts';

/**
 * Lists the programs the user can access.
 * @param user - User requesting the programs.
 * @param filterValues - Validated sort and pagination options.
 * @returns A page of matching programs.
 * @example getProgramTableData(user, filterValues) // { rows, nextCursor }
 */
export function getProgramTableData(user: SessionUser, filterValues: ProgramTableQuery) {
  // 1. Find accessible programs.
  const rowsQuery = getProgramRows(programAccessScope(user, sql`p.id`));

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
