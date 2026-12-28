import { sql } from '../../../../../common/db/client.ts';
import { paginateQuery } from '../../../../../common/services/cursorPagination.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { buildTaskFilters, getTaskRows } from '../../common/services/task.service.ts';
import type { TaskTableQuery } from '../contracts/taskTable.schemas.ts';

/**
 * Lists matching tasks.
 * @param user - User whose staff scope controls reads and per-row write capabilities.
 * @param filterValues - Validated task filters, sorting, and cursor inputs.
 * @returns A bounded page of scheduled tasks.
 * @example getTaskTableData(user, filterValues) // { rows, nextCursor }
 */
export async function getTaskTableData(user: AccessTokenPayload, filterValues: TaskTableQuery) {
  // 1. Load the matching tasks.
  const rowsQuery = getTaskRows(user, buildTaskFilters(filterValues));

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
