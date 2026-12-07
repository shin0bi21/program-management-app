import { sql } from '../../../../../common/db/client.ts';
import type { LeadQuery } from '../../lead.schemas.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { getLeadRows, type LeadRow } from '../leadRowQuery.ts';
import { buildLeadFilters } from '../leadRowQuery.ts';

/**
 * Lists matching leads.
 * @param filterValues - Validated origin, submitter, status, program, search, and optional cursor inputs.
 * @returns A page of up to 50 rows when paginate=true, otherwise all matching canonical lead rows.
 * @example getLeadTableData(filterValues) // { rows, nextCursor } when filterValues.paginate is set
 */
export function getLeadTableData(filterValues: LeadQuery) {
  // 1. Find matching leads.
  const appliedFilters = buildLeadFilters(filterValues);
  const rowsQuery = getLeadRows(appliedFilters);

  // 2. Choose the lead order.
  const sortValue = {
    firstName: sql`LOWER("row".youth_first_name)`,
    lastName: sql`LOWER("row".youth_last_name)`,
    school: sql`LOWER("row".school)`,
    program: sql`LOWER("row".recommended_program)`,
    status: sql`"row".status::text`,
    created: sql`"row".created_at::text`,
  }[filterValues.sort]!;

  // 3. Return the requested list or page.
  if (filterValues.paginate === undefined) {
    const sortDirection = filterValues.direction === 'asc' ? sql`ASC` : sql`DESC`;
    return sql<LeadRow[]>`
      SELECT "row".*
      FROM (${rowsQuery}) "row"
      ORDER BY ${sortValue} ${sortDirection} NULLS LAST, "row".id ${sortDirection}
    `;
  }

  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
