import { sql } from '../../../../../common/db/client.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import type { Task } from '../../common/contracts/task.schemas.ts';
import { getTaskRows } from '../../common/services/task.service.ts';
import type { AssignedTaskQuery } from '../contracts/taskDashboard.schemas.ts';

/**
 * Lists accessible open tasks ordered by due date.
 * @param user - User whose staff scope is checked.
 * @param query - Optional assignee.
 * @example getAssignedTasks(user, { staffId }) // open schedule
 */
export async function getAssignedTasks(user: AccessTokenPayload, query: AssignedTaskQuery) {
  // 1. Load open tasks for the requested staff member.
  return sql<Task[]>`
    ${getTaskRows(user, sql`
      ${query.staffId ? sql`task.staff_id = ${query.staffId}` : sql`TRUE`}
      AND task.status = 'open'
    `)}
    ORDER BY task.due_date, task.title, task.id
  `;
}
