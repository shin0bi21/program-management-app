import crypto from 'crypto';
import { sql, asTransactionSql } from '../../../../common/db/client.ts';
import { updateRowAudit, upsertRecord } from '../../../../common/services/auditRow.ts';
import { audit } from '../../../../common/services/auditService.ts';
import { ConflictError, NotFoundError, InternalServerError } from '../../../../common/errors.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import type { AssignedTaskQuery, SetTaskInput, TaskPlacementInput } from '../task.schemas.ts';
import { staffWriteScope } from '../../../../common/policies/staff.policies.ts';
import { getTaskRows, type TaskRow } from './taskRowQuery.ts';
import { TASK_CATEGORY_OPTIONS, TASK_STATUS_OPTIONS } from './taskReferenceData.ts';
import { assertProgramExists, assertStaffActive } from '../../staffChecks.ts';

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
 * Creates or replaces a task and audits the canonical change.
 * @param input - Validated task details.
 * @param user - User whose write access is checked.
 * @param id - Existing task to replace; omit to create. Unknown or inaccessible IDs are 404.
 * @example setTask(input, user, taskId) // canonical saved task
 */
export async function setTask(input: SetTaskInput, user: AccessTokenPayload, id?: string) {
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

    // 1. Lock the existing task as the audit's previous value.
    let previous: TaskRow | undefined;
    if (id) {
      [previous] = await trx<TaskRow[]>`
        ${getTaskRows(user, trx`
          task.id = ${id}
          AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
        `, trx)}
        FOR UPDATE OF task
      `;
      if (!previous) throw new NotFoundError('Task not found');
    }

    // 2. Check the selected staff member and program.
    await assertStaffActive(input.staffId, trx);
    await assertProgramExists(input.programId, trx);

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
    const [written] = await upsertRecord(trx, 'tasks', values, { id, userId: user.userId, createOnly: { state: 'open' } });
    if (!written) throw new InternalServerError('Task save returned no record');

    // 4. Read and audit the canonical saved task.
    const [saved] = await getTaskRows(user, trx`task.id = ${written.id}`, trx);
    if (!saved) throw new InternalServerError('Saved task record is unavailable');
    await audit(trx, user.userId, transactionId, 'tasks', saved.id, previous ? 'UPDATE' : 'INSERT',
      previous ? { ...previous } : null, { ...saved });

    return saved;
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
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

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
      SET staff_id = ${nextStaffId}, start_date = ${input.startDate}, due_date = ${input.dueDate},
        ${updateRowAudit(trx, user.userId)}
      WHERE id = ${id}
      RETURNING id
    `;
    if (!rows[0]) throw new InternalServerError('Task update returned no record');
    const [updated] = await getTaskRows(user, trx`task.id = ${id}`, trx);
    if (!updated) throw new InternalServerError('Saved task record is unavailable');

    // 4. Record the change.
    await audit(trx, user.userId, transactionId, 'tasks', id, 'UPDATE', { ...existing }, { ...updated });

    // 5. Return the complete saved task before commit.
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
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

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
      SET state = ${state},
        ${updateRowAudit(trx, user.userId)}
      WHERE id = ${id}
      RETURNING id
    `;
    if (!rows[0]) throw new InternalServerError('Task update returned no record');
    const [updated] = await getTaskRows(user, trx`task.id = ${id}`, trx);
    if (!updated) throw new InternalServerError('Saved task record is unavailable');

    // 4. Record the change.
    await audit(trx, user.userId, transactionId, 'tasks', id, 'UPDATE',
      { ...existing }, { ...updated });

    // 5. Return the complete saved task before commit.
    return updated;
  });
}

/**
 * Deletes an accessible task unless historical Hours still reference it.
 * @param id - Task to delete.
 * @param user - User whose write access is checked.
 * @example deleteTask(taskId, user) // throws 409 when hours exist
 */
export async function deleteTask(id: string, user: AccessTokenPayload) {
  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);
    const transactionId = crypto.randomUUID();

    // 1. Lock the accessible task.
    const existingRows = await trx<TaskRow[]>`
      ${getTaskRows(user, trx`
        task.id = ${id}
        AND ${staffWriteScope(user, 'write:tasks', trx`task.staff_id`)}
      `, trx)}
      FOR UPDATE OF task
    `;
    if (!existingRows.length) throw new NotFoundError('Task not found');

    // 2. Preserve any historical task reference.
    const deleted = await trx`
      DELETE
      FROM tasks
      WHERE id = ${id} AND NOT EXISTS (SELECT 1 FROM time_entries WHERE task_id = ${id})
      RETURNING id
    `;
    if (!deleted.length) throw new ConflictError('This task has historical Hours. Close it instead.');
    await audit(trx, user.userId, transactionId, 'tasks', id, 'DELETE',
      { ...existingRows[0] }, null);
  });
}
