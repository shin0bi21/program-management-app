import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { buildHoursFilters, getHoursRows } from '../../common/services/hours.service.ts';
import type { HoursTableQuery } from '../contracts/hoursTable.schemas.ts';

/**
 * Lists matching hours entries.
 * @param user - User whose staff scope constrains the hours collection.
 * @param filterValues - Validated domain/date filters, sorting, and cursor inputs.
 * @returns A bounded page with numeric hours and canonical entry details.
 * @example getHoursTableData(user, filterValues) // { rows, nextCursor }
 */
export function getHoursTableData(user: AccessTokenPayload, filterValues: HoursTableQuery) {
  // 1. Filter canonical hours rows by the selected values and inclusive dates.
  const appliedFilters = sql`
    ${buildHoursFilters(filterValues)}
    AND ${filterValues.start && filterValues.end
      ? sql`entry.date BETWEEN ${filterValues.start}::date AND ${filterValues.end}::date`
      : sql`TRUE`}
  `;
  const rowsQuery = getHoursRows(user, appliedFilters);

  // 2. Sort and paginate the complete rows using the selected field.
  const sortValue = {
    firstName: sql`LOWER("row".first_name)`,
    lastName: sql`LOWER("row".last_name)`,
    date: sql`"row".date`,
    program: sql`LOWER("row".program)`,
    cycle: sql`LOWER("row".cycle)`,
    category: sql`"row".category::text`,
    hours: sql`"row".hours`,
    note: sql`LOWER("row".note)`,
  }[filterValues.sort]!;

  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
