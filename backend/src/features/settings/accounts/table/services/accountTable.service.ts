import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { AccountQuery } from '../../common/contracts/account.schemas.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { buildAccountFilters } from '../../common/services/account.service.ts';
import { getAccountRows } from '../../common/services/account.service.ts';

/**
 * Lists one page of matching accounts.
 * @param user - User whose role determines account visibility; callers enforce route permissions.
 * @param filterValues - Validated role/status/search, sorting, and optional cursor inputs.
 * @returns A page of up to 50 rows in the requested order and the cursor for the next page.
 * @example getAccountTableData(user, filterValues) // { rows, nextCursor }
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

  // 3. Return the requested page.
  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
