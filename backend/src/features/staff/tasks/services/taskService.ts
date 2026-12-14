import { sql } from '../../../../common/db/client.ts';
import { transaction, upsertRecord } from '../../../../common/services/dataService.ts';
import { ConflictError, NotFoundError, InternalServerError, isForeignKeyViolation } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { AssignedTaskQuery, SetTaskInput, TaskPlacementInput } from '../task.schemas.ts';
import { staffWriteScope } from '../../../../common/policies/staff.policies.ts';
import { getTaskRows, type TaskRow } from './taskRowQuery.ts';
import { TASK_CATEGORY_OPTIONS, TASK_STATUS_OPTIONS } from './taskReferenceData.ts';
import { assertStaffActive } from '../../staffChecks.ts';

/**
 * Lists accessible open tasks ordered by due date.
 * @param user - User whose staff scope is checked.
 * @param query - Optional assignee.
 * @example getAssignedTasks(user, { staffId }) // open schedule
 */
export async function getAssignedTasks(user: AccessTokenPayload, query: AssignedTaskQuery) {
  // 1. Load tasks in the requested staff and state scope.
  return sql<TaskRow[]>`
    ${getTaskRows(user, sql`
      ${query.staffId ? sql`task.staff_id = ${query.staffId}` : sql`TRUE`}
      AND task.state = 'open'
    `)}
    ORDER BY task.due_date, task.title, task.id
  `;
}

/**
 * Lists task categories and displayed statuses.
 * @example getTaskReferenceData() // categories and statuses
 */
export function getTaskReferenceData() {
  return { categories: TASK_CATEGORY_OPTIONS, statuses: TASK_STATUS_OPTIONS };
}

/**
 * Creates or replaces a task.
 * @param input - Validated task details; the program foreign key rejects an unknown program as 404.
 * @param user - User whose write access is checked.
 * @param id - Existing task to replace; omit to create. Unknown or inaccessible IDs are 404.
 * @example setTask(input, user, taskId) // canonical saved task
 */
export async function setTask(input: SetTaskInput, user: AccessTokenPayload, id?: string) {
  return transaction(user.userId, 'setTask', async trx => {
    // 1. Require an existing task the user may write.
    if (id) {
      const [previous] = await getTaskRows(user, trx`
        task.id = ${id}
        AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
      `, trx);
      if (!previous) throw new NotFoundError('Task not found');
    }

    // 2. Check the selected staff member.
    await assertStaffActive(input.staffId, trx);

    // 3. Save the task, preserving its lifecycle and creation metadata.
    const values = {
      staffId: input.staffId,
      title: input.title,
      programId: input.programId,
      category: input.category,
      startDate: input.startDate,
      dueDate: input.dueDate,
      details: input.details,
    };
    const [written] = await upsertRecord(trx, 'tasks', values, { id, createOnly: { state: 'open' } });
    if (!written) throw new InternalServerError('Task save returned no record');

    // 4. Read the canonical saved task.
    const [saved] = await getTaskRows(user, trx`task.id = ${written.id}`, trx);
    if (!saved) throw new InternalServerError('Saved task record is unavailable');
    return saved;
  }).catch(error => {
    if (isForeignKeyViolation(error, 'tasks_program_id_fkey')) {
      throw Object.assign(new NotFoundError('Program not found'), { cause: error });
    }
    throw error;
  });
}

/**
 * Moves or resizes a task without changing its content.
 * @param id - Task to change.
 * @param input - Validated dates and optional assignee.
 * @param user - User whose write access is checked.
 * @example updateTaskPlacement(taskId, input, user)
 */
export async function updateTaskPlacement(
  id: string,
  input: TaskPlacementInput,
  user: AccessTokenPayload,
) {
  return transaction(user.userId, 'updateTaskPlacement', async trx => {
    // 1. Lock the accessible task.
    const existingRows = await trx<TaskRow[]>`
      ${getTaskRows(user, trx`
        task.id = ${id}
        AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
      `, trx)}
      FOR UPDATE OF task
    `;
    if (!existingRows.length) throw new NotFoundError('Task not found');

    // 2. Check the destination assignee if reassigning.
    const existing = existingRows[0];
    const nextStaffId = input.staffId ?? existing.staffId;
    if (nextStaffId !== existing.staffId) await assertStaffActive(nextStaffId, trx);

    // 3. Save the placement.
    const rows = await trx<{ id: string }[]>`
      UPDATE tasks
      SET staff_id = ${nextStaffId}, start_date = ${input.startDate}, due_date = ${input.dueDate}
      WHERE id = ${id}
      RETURNING id
    `;
    if (!rows[0]) throw new InternalServerError('Task update returned no record');
    const [updated] = await getTaskRows(user, trx`task.id = ${id}`, trx);
    if (!updated) throw new InternalServerError('Saved task record is unavailable');
    return updated;
  });
}

/**
 * Reopens or closes a task and returns its saved record.
 * @param id - Task to change.
 * @param state - Requested lifecycle state.
 * @param user - User whose write access is checked.
 * @example updateTaskState(taskId, 'closed', user)
 */
export async function updateTaskState(id: string, state: TaskRow['state'], user: AccessTokenPayload) {
  return transaction(user.userId, 'updateTaskState', async trx => {
    // 1. Lock the accessible task.
    const [existing] = await trx<TaskRow[]>`
      ${getTaskRows(user, trx`
        task.id = ${id}
        AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
      `, trx)}
      FOR UPDATE OF task
    `;
    if (!existing) throw new NotFoundError('Task not found');

    // 2. Check the requested state.
    if (state === existing.state) {
      throw new ConflictError('Task already has the requested state');
    }

    // 3. Save the task state.
    const rows = await trx<{ id: string }[]>`
      UPDATE tasks
      SET state = ${state}
      WHERE id = ${id}
      RETURNING id
    `;
    if (!rows[0]) throw new InternalServerError('Task update returned no record');
    const [updated] = await getTaskRows(user, trx`task.id = ${id}`, trx);
    if (!updated) throw new InternalServerError('Saved task record is unavailable');
    return updated;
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
  await transaction(user.userId, 'deleteTask', async trx => {
    const deleted = await trx`
      DELETE
      FROM tasks task
      WHERE task.id = ${id} AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
      RETURNING task.id
    `;
    if (!deleted.length) throw new NotFoundError('Task not found');
  }).catch(error => {
    if (isForeignKeyViolation(error, 'time_entries_task_id_fkey')) {
      throw Object.assign(new ConflictError('This task has historical Hours. Close it instead.'), { cause: error });
    }
    throw error;
  });
}
