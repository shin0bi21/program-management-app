import { sql } from '../../../../common/db/client.ts';
import type { YouthQuery } from '../../../../contracts/youth/youth.schemas.ts';
import { paginateQuery } from '../../../../common/services/cursorPagination.ts';
import { buildYouthFilters } from '../youthRowQuery.ts';
import { getYouthRows } from '../youthRowQuery.ts';

/**
 * Lists one page of matching youth profiles.
 * @param filterValues - Selected programs, cycles, search text, sorting, and optional cursor after request validation.
 * @returns A page of up to 50 rows in the requested order and the cursor for the next page.
 * @example getYouthTableData(filterValues) // { rows, nextCursor }
 */
export function getYouthTableData(filterValues: YouthQuery) {
  // 1. Restrict the canonical profile query to youth and the requested filters.
  const appliedFilters = buildYouthFilters(filterValues);
  const rowsQuery = getYouthRows(appliedFilters);

  // 2. Keep list-only sort calculations outside the canonical profile projection.
  const sortValue = {
    firstName: sql`LOWER("row".first_name)`,
    lastName: sql`LOWER("row".last_name)`,
    dateOfBirth: sql`"row".date_of_birth`,
    school: sql`LOWER("row".school_name)`,
    activeProgram: sql`LOWER("row".active_program->>'program')`,
  }[filterValues.sort]!;

  // 3. Return the requested page.
  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
