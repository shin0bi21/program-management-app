import { sql } from '../../../../../common/db/client.ts';
import type { LeadQuery } from '../../common/contracts/lead.schemas.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { getLeadRows } from '../../common/services/lead.service.ts';
import { buildLeadFilters } from '../../common/services/lead.service.ts';

/**
 * Lists one page of matching leads.
 * @param filterValues - Validated origin, submitter, status, program, search, and optional cursor inputs.
 * @returns A page of up to 50 canonical lead rows and the cursor for the next page.
 * @example getLeadTableData(filterValues) // { rows, nextCursor }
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

  // 3. Return the requested page.
  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
