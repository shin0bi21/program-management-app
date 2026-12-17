import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { SessionTableQuery } from '../../../../../contracts/programming/sessions/session.schemas.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { buildSessionFilters, getSessionRows } from '../sessionRowQuery.ts';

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
    time: sql`"row".start_time`,
    type: sql`LOWER("row".session_type::text)`,
    status: sql`"row".status`,
  }[filterValues.sort]!;

  // 3. Return the requested page.
  return paginateQuery(filteredRows, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
