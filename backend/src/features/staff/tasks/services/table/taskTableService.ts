import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { TaskListQuery } from '../../../../../contracts/staff/tasks/task.schemas.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import { getTaskRows } from '../taskRowQuery.ts';
import { buildTaskFilters, resolveTaskDateRange } from '../taskRowQuery.ts';

/**
 * Lists matching tasks.
 * @param user - User whose staff scope controls reads and per-row write capabilities.
 * @param filterValues - Validated task filters, sorting, and cursor inputs.
 * @returns A bounded page of scheduled tasks; unavailable or disjoint date bounds return an empty page.
 * @example getTaskTableData(user, filterValues) // { rows, nextCursor }
 */
export async function getTaskTableData(user: AccessTokenPayload, filterValues: TaskListQuery) {
  // 1. Load the matching tasks.
  const range = await resolveTaskDateRange(filterValues);
  const appliedFilters = buildTaskFilters(filterValues);
  const dateFilter = range
    ? sql`task.start_date <= ${range.end}::date AND task.due_date >= ${range.start}::date`
    : sql`FALSE`;
  const rowsQuery = getTaskRows(user, sql`
    ${appliedFilters}
    AND ${dateFilter}
  `);

  // 2. Choose the order and load the page.
  const sortValue = {
    firstName: sql`LOWER("row".first_name)`,
    lastName: sql`LOWER("row".last_name)`,
    title: sql`LOWER("row".title)`,
    category: sql`"row".category::text`,
    program: sql`LOWER("row".program)`,
    startDate: sql`"row".start_date`,
    dueDate: sql`"row".due_date`,
    status: sql`"row".status`,
  }[filterValues.sort]!;

  return paginateQuery(rowsQuery, {
    sortValue,
    direction: filterValues.direction,
    cursor: filterValues.cursor,
  });
}
