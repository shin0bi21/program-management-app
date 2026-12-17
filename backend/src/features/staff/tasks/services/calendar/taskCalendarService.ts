import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { TaskCalendarQuery } from '../../../../../contracts/staff/tasks/task.schemas.ts';
import { buildTaskFilters, resolveTaskDateRange } from '../taskRowQuery.ts';
import { getTaskRows, type TaskRow } from '../taskRowQuery.ts';

/**
 * Loads accessible tasks overlapping the requested calendar range.
 * @param user - User whose staff scope limits the rows.
 * @param query - Validated date and task filters.
 * @example getTaskCalendarData(user, query) // complete matching tasks
 */
export async function getTaskCalendarData(
  user: AccessTokenPayload,
  query: TaskCalendarQuery,
) {
  // 1. Find the requested dates.
  const range = await resolveTaskDateRange(query);
  if (!range) return [];

  // 2. Load matching tasks.
  const appliedFilters = buildTaskFilters(query);
  return sql<TaskRow[]>`
    ${getTaskRows(user, sql`
      task.start_date <= ${range.end}::date
      AND task.due_date >= ${range.start}::date
      AND ${appliedFilters}
    `)}
    ORDER BY task.start_date, task.due_date, task.title, task.id
  `;
}
