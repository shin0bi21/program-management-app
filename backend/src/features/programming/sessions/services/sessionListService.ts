import { sql } from '../../../../common/db/client';
import type { AccessTokenPayload } from '../../../../common/types/auth';
import type { SessionListQuery } from '../session.schemas';
import { paginateQuery } from '../../../../common/services/cursorPagination';
import { getSessionRows, type SessionRow } from './sessionRowQuery';
import { buildSessionFilters } from './sessionRowQuery';

/**
 * Lists matching sessions.
 * @param user - User whose program access scopes the rows; callers enforce route permissions.
 * @param filterValues - Validated list filters; unpaged calendar ranges default to ascending order.
 * @returns A page of up to 50 rows when paginate=true, otherwise the complete matching rows.
 * @example listSessions(user, filterValues) // { rows, nextCursor } when filterValues.paginate is set
 */
export function listSessions(user: AccessTokenPayload, filterValues: SessionListQuery) {
  // 1. Filter the canonical, access-scoped session rows.
  const filteredRows = buildSessionFilters(getSessionRows(user), filterValues);
  const direction = filterValues.paginate === undefined && filterValues.start ? 'asc' : filterValues.direction;

  // 2. Choose the session sort and delegate cursor execution and response shaping.
  const sortValue = {
    program: sql`LOWER("row".program)`,
    cycle: sql`LOWER("row".cycle)`,
    title: sql`LOWER("row".title)`,
    date: sql`"row".date`,
    time: sql`"row".start_time`,
    type: sql`LOWER("row".session_type::text)`,
    status: sql`"row".state`,
  }[filterValues.sort]!;

  // 3. Keep complete lookups separate from bounded cursor pages.
  if (filterValues.paginate === undefined) {
    const sortDirection = direction === 'asc' ? sql`ASC` : sql`DESC`;
    return sql<SessionRow[]>`
      SELECT "row".*
      FROM (${filteredRows}) "row"
      ORDER BY ${sortValue} ${sortDirection} NULLS LAST, "row".id ${sortDirection}
    `;
  }

  return paginateQuery(filteredRows, {
    sortValue,
    direction,
    cursor: filterValues.cursor,
  });
}
