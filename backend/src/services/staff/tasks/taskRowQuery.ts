import { sql } from '../../../db/client';
import { taskReadScopePredicate, taskWriteScopePredicate } from '../../../policies/taskPolicy';
import type { AccessTokenPayload } from '../../../types/auth';
import type { SetTaskInput, TaskState } from '../../../validation/taskSchemas';
import {
  TASK_CATEGORY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from './taskReferenceData';

export interface TaskRow {
  id: string;
  staffId: string;
  title: string;
  programId: string;
  category: SetTaskInput['category'];
  startDate: string;
  dueDate: string;
  state: TaskState;
  status: TaskState;
  details: string | null;

  firstName: string;
  lastName: string;

  program: string;

  categoryLabel: string;
  schedule: 'upcoming' | 'in_progress' | 'overdue' | null;
  statusLabel: string;
  writable: boolean;
}

const categoryLabels = Object.fromEntries(TASK_CATEGORY_OPTIONS.map(option => [option.id, option.name]));
const statusLabels = Object.fromEntries(TASK_STATUS_OPTIONS.map(option => [option.id, option.name]));

/** Groups open tasks by their start and due dates. */
const taskSchedule = sql`
  CASE
    WHEN task.state <> 'open' THEN NULL
    WHEN task.start_date > CURRENT_DATE THEN 'upcoming'
    WHEN task.due_date < CURRENT_DATE THEN 'overdue'
    ELSE 'in_progress'
  END
`;

/**
 * Builds canonical task rows within the user's readable staff scope.
 * @param user - User whose staff scope is always enforced.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @returns Complete rows with labels and policy-derived write access.
 * @example getTaskRows(user, appliedFilters, trx)
 */
export function getTaskRows(user: AccessTokenPayload, appliedFilters = sql`TRUE`, query = sql) {
  // 1. Read complete task records within the user's staff scope.
  return query<TaskRow[]>`
    SELECT
      task.id,
      task.staff_id,
      task.title,
      task.program_id,
      task.category,
      task.start_date,
      task.due_date,
      task.state,
      task.state AS status,
      task.details,

      staff.first_name,
      staff.last_name,

      program.title AS program,

      ${query.json(categoryLabels)}::jsonb ->> task.category AS category_label,
      ${taskSchedule} AS schedule,
      ${query.json(statusLabels)}::jsonb ->> task.state AS status_label,
      ${taskWriteScopePredicate(user, query`task.staff_id`)} AS writable
    FROM tasks task
    INNER JOIN users staff ON staff.id = task.staff_id
    INNER JOIN programs program ON program.id = task.program_id
    WHERE ${taskReadScopePredicate(user, query`task.staff_id`)}
      AND (${appliedFilters})
  `;
}
