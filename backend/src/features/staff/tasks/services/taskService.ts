import { sql } from '../../../../common/db/client.ts';
import { deleteData, saveData, upsertRecord } from '../../../../common/services/dataService.ts';
import { ConflictError, type ConstraintErrors } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { AssignedTaskQuery, SetTaskInput, SetTaskPlacementInput, Task, TaskStatus } from '../../../../contracts/staff/tasks/task.schemas.ts';
import { staffWriteScope } from '../../../../common/policies/staff.policies.ts';
import { getTaskRows } from './taskRowQuery.ts';
import { TASK_CATEGORY_OPTIONS, TASK_SCHEDULE_OPTIONS, TASK_STATUS_OPTIONS } from './taskReferenceData.ts';
import { assertStaffActive } from '../../staffChecks.ts';

const TASK_CONSTRAINTS: ConstraintErrors = {
  time_entries_task_id_fkey: 'Task cannot be deleted because hours have been logged',
};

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

/**
 * Lists task categories, statuses, and open-task schedule groups.
 * @example getTaskReferenceData() // categories, statuses, and schedules
 */
export function getTaskReferenceData() {
  return { categories: TASK_CATEGORY_OPTIONS, statuses: TASK_STATUS_OPTIONS, schedules: TASK_SCHEDULE_OPTIONS };
}

/**
 * Creates or replaces a task.
 * @param input - Validated task details, including the required program ID.
 * @param user - User whose write access is checked.
 * @param id - Existing task to replace; omit to create. Unknown or inaccessible IDs are 404.
 * @example setTask(input, user, taskId) // the saved task
 */
export async function setTask(input: SetTaskInput, user: AccessTokenPayload, id?: string) {
  return saveData({
    table: 'tasks',
    userId: user.userId,
    id,
    notFound: 'Task not found',
    read: (trx, taskId) => getTaskRows(user, trx`
      task.id = ${taskId}
      AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
    `, trx),
    write: async trx => {
      // 1. Check the selected staff member.
      await assertStaffActive(input.staffId, trx);

      // 2. Save the task. A new task starts open; an edit keeps its status.
      return upsertRecord(trx, 'tasks', {
        staffId: input.staffId,
        title: input.title,
        programId: input.programId,
        category: input.category,
        startDate: input.startDate,
        dueDate: input.dueDate,
        details: input.details,
      }, { id, createOnly: { status: 'open' } });
    },
  });
}

/**
 * Moves or resizes a task without changing its content.
 * @param id - Task to change.
 * @param input - Validated dates and optional assignee.
 * @param user - User whose write access is checked.
 * @example setTaskPlacement(taskId, input, user)
 */
export async function setTaskPlacement(
  id: string,
  input: SetTaskPlacementInput,
  user: AccessTokenPayload,
) {
  return saveData({
    table: 'tasks',
    userId: user.userId,
    id,
    notFound: 'Task not found',
    read: (trx, taskId) => getTaskRows(user, trx`
      task.id = ${taskId}
      AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
    `, trx),
    write: async (trx, previous) => {
      // 1. Check the destination assignee if reassigning.
      const staffId = input.staffId ?? previous.staffId;
      if (staffId !== previous.staffId) await assertStaffActive(staffId, trx);

      // 2. Save the placement.
      return trx<{ id: string }[]>`
        UPDATE tasks
        SET staff_id = ${staffId}, start_date = ${input.startDate}, due_date = ${input.dueDate}
        WHERE id = ${id}
        RETURNING id
      `;
    },
  });
}

/**
 * Reopens or closes a task and returns its saved record.
 * @param id - Task to change.
 * @param status - Requested status.
 * @param user - User whose write access is checked.
 * @example setTaskStatus(taskId, 'closed', user)
 */
export async function setTaskStatus(id: string, status: TaskStatus, user: AccessTokenPayload) {
  return saveData({
    table: 'tasks',
    userId: user.userId,
    id,
    notFound: 'Task not found',
    read: (trx, taskId) => getTaskRows(user, trx`
      task.id = ${taskId}
      AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
    `, trx),
    write: async (trx, previous) => {
      // 1. Check the requested status.
      if (status === previous.status) {
        throw new ConflictError('Task already has the requested status');
      }

      // 2. Save the task status.
      return trx<{ id: string }[]>`
        UPDATE tasks
        SET status = ${status}
        WHERE id = ${id}
        RETURNING id
      `;
    },
  });
}

/**
 * Deletes a task the user may write; unknown or unwritable tasks are 404.
 * The hours foreign key keeps a task that logged hours reference, as a 409.
 * @param id - Task to delete.
 * @param user - User whose write access is checked.
 * @example deleteTask(taskId, user) // throws 409 when hours exist
 */
export async function deleteTask(id: string, user: AccessTokenPayload) {
  await deleteData({
    table: 'tasks',
    userId: user.userId,
    id,
    notFound: 'Task not found',
    constraints: TASK_CONSTRAINTS,
    read: (trx, taskId) => getTaskRows(user, trx`
      task.id = ${taskId}
      AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
    `, trx),
  });
}
