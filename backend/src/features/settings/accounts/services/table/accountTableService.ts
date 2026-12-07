import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { AccountQuery } from '../../account.schemas.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { buildAccountFilters } from '../accountRowQuery.ts';
import { getAccountRows, type AccountRow } from '../accountRowQuery.ts';

/**
 * Lists matching accounts.
 * @param user - User whose role determines account visibility; callers enforce route permissions.
 * @param filterValues - Validated role/status/search, sorting, and optional cursor-page inputs.
 * @returns A page of up to 50 rows when paginate=true, otherwise all matching rows in the requested order.
 * @example getAccountTableData(user, filterValues) // { rows, nextCursor } when filterValues.paginate is set
 */
export function getAccountTableData(user: AccessTokenPayload, filterValues: AccountQuery) {
  // 1. Load the matching accounts.
  const appliedFilters = buildAccountFilters(user, filterValues);
  const rowsQuery = getAccountRows(appliedFilters);

  // 2. Choose the account order.
  const sortValue = {
    name: sql`LOWER("row".first_name || ' ' || "row".last_name)`,
    email: sql`LOWER("row".email)`,
    role: sql`"row".role::text`,
    status: sql`"row".status::text`,
    createdAt: sql`"row".created_at::text`,
  }[filterValues.sort]!;

  // 3. Return the requested list or page.
  if (filterValues.paginate === undefined) {
    const sortDirection = filterValues.direction === 'asc' ? sql`ASC` : sql`DESC`;
    return sql<AccountRow[]>`
      SELECT "row".*
      FROM (${rowsQuery}) "row"
      ORDER BY ${sortValue} ${sortDirection}, "row".id ${sortDirection}
    `;
  }

  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
