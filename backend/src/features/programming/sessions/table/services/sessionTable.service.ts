import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { buildSessionFilters, getSessionRows } from '../../common/services/session.service.ts';
import type { SessionTableQuery } from '../contracts/sessionTable.schemas.ts';

/**
 * Lists one page of matching sessions.
 * @param user - User whose program access scopes the rows; callers enforce route permissions.
 * @param filterValues - Validated table filters, optional date bounds, sorting, and cursor.
 * @returns A page of up to 50 rows in the requested order and the cursor for the next page.
 * @example getSessionTableData(user, filterValues) // { rows, nextCursor }
 */
export function getSessionTableData(user: AccessTokenPayload, filterValues: SessionTableQuery) {
  // 1. Filter the canonical, access-scoped session rows.
  const filteredRows = buildSessionFilters(getSessionRows(user), filterValues);

  // 2. Choose the session order.
  const sortValue = {
    program: sql`LOWER("row".program)`,
    cycle: sql`LOWER("row".cycle)`,
    title: sql`LOWER("row".title)`,
    date: sql`"row".date`,
    startTime: sql`"row".start_time`,
    endTime: sql`"row".end_time`,
    type: sql`"row".session_type::text`,
    status: sql`"row".status`,
  }[filterValues.sort]!;

  // 3. Return the requested page.
  return paginateQuery(filteredRows, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
