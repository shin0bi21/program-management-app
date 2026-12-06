import crypto from 'crypto';
import { sql, asTransactionSql } from '../../../db/client';
import { audit } from '../../shared/auditService';
import { ConflictError, NotFoundError, InternalServerError } from '../../../errors';
import type { AccessTokenPayload } from '../../../types/auth';
import type { AssignedTaskQuery, SetTaskInput, TaskPlacementInput } from '../../../validation/taskSchemas';
import { assertTaskWriteAccess, taskWriteScopePredicate } from '../../../policies/taskPolicy';
import { getTaskRows, type TaskRow } from './taskRowQuery';
import { TASK_CATEGORY_OPTIONS, TASK_STATUS_OPTIONS } from './taskReferenceData';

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
 * Creates or replaces an open task and audits the canonical change.
 * @param input - Validated task details.
 * @param user - User whose write access is checked.
 * @param id - Existing task to replace; omit to create. Unknown or inaccessible IDs are 404; closed tasks are 409.
 * @example setTask(input, user, taskId) // canonical saved task
 */
export async function setTask(input: SetTaskInput, user: AccessTokenPayload, id?: string) {
  // 1. Check the assignee.
  assertTaskWriteAccess(user, input.staffId);
  const transactionId = crypto.randomUUID();

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);

    // 2. Lock the existing task as the audit's previous value.
    let previous: TaskRow | undefined;
    if (id) {
      [previous] = await trx<TaskRow[]>`
        ${getTaskRows(user, trx`
          task.id = ${id}
          AND ${taskWriteScopePredicate(user, trx`task.staff_id`)}
        `, trx)}
        FOR UPDATE OF task
      `;
      if (!previous) throw new NotFoundError('Task not found');
      if (previous.state === 'closed') {
        throw new ConflictError('Closed tasks must be reopened before they can be edited');
      }
    }

    // 3. Check the selected staff member and program.
    await assertStaffActive(input.staffId, trx);
    await assertProgramExists(input.programId, trx);

    // 4. Save the task, preserving its lifecycle and creation metadata.
    const rows = await trx<{ id: string }[]>`
      INSERT INTO tasks (
        id, staff_id, title, program_id, category, start_date, due_date, state, details, created_by, updated_by
      ) VALUES (
        ${id ?? crypto.randomUUID()}, ${input.staffId}, ${input.title}, ${input.programId}, ${input.category},
        ${input.startDate}, ${input.dueDate}, 'open', ${input.details}, ${user.userId}, ${user.userId}
      )
      ON CONFLICT (id) DO UPDATE SET
        staff_id = EXCLUDED.staff_id, title = EXCLUDED.title, program_id = EXCLUDED.program_id,
        category = EXCLUDED.category, start_date = EXCLUDED.start_date, due_date = EXCLUDED.due_date,
        details = EXCLUDED.details, updated_by = EXCLUDED.updated_by, updated_at = NOW()
      RETURNING id
    `;
    if (!rows[0]) throw new InternalServerError('Task save returned no record');

    // 5. Read and audit the canonical saved task.
    const [saved] = await getTaskRows(user, trx`task.id = ${rows[0].id}`, trx);
    if (!saved) throw new InternalServerError('Saved task record is unavailable');
    await audit(trx, user.userId, transactionId, 'tasks', saved.id, previous ? 'UPDATE' : 'INSERT',
      previous ? { ...previous } : null, { ...saved });

    return saved;
  });
}

/**
 * Moves or resizes an open task without changing its content.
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
  // 1. Check the destination assignee.
  if (input.staffId) assertTaskWriteAccess(user, input.staffId);
  const transactionId = crypto.randomUUID();

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);

    // 2. Lock the accessible task.
    const existingRows = await trx<TaskRow[]>`
      ${getTaskRows(user, trx`
        task.id = ${id}
        AND ${taskWriteScopePredicate(user, trx`task.staff_id`)}
      `, trx)}
      FOR UPDATE OF task
    `;
    if (!existingRows.length) throw new NotFoundError('Task not found');

    // 3. Check whether the task can move.
    const existing = existingRows[0];
    if (existing.state === 'closed') {
      throw new ConflictError('Closed tasks must be reopened before their placement can change');
    }
    const nextStaffId = input.staffId ?? existing.staffId;
    if (nextStaffId !== existing.staffId) await assertStaffActive(nextStaffId, trx);

    // 4. Save the placement.
    const rows = await trx<{ id: string }[]>`
      UPDATE tasks
      SET staff_id = ${nextStaffId}, start_date = ${input.startDate}, due_date = ${input.dueDate},
        updated_by = ${user.userId}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING id
    `;
    if (!rows[0]) throw new InternalServerError('Task update returned no record');
    const [updated] = await getTaskRows(user, trx`task.id = ${id}`, trx);
    if (!updated) throw new InternalServerError('Saved task record is unavailable');

    // 5. Record the change.
    await audit(trx, user.userId, transactionId, 'tasks', id, 'UPDATE', { ...existing }, { ...updated });

    // 6. Return the complete saved task before commit.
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
  const transactionId = crypto.randomUUID();

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);

    // 1. Lock the accessible task.
    const [existing] = await trx<TaskRow[]>`
      ${getTaskRows(user, trx`
        task.id = ${id}
        AND ${taskWriteScopePredicate(user, trx`task.staff_id`)}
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
        updated_by = ${user.userId}, updated_at = NOW()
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
  const transactionId = crypto.randomUUID();

  return sql.begin(async tx => {
    const trx = asTransactionSql(tx);

    // 1. Lock the accessible task.
    const existingRows = await trx<TaskRow[]>`
      ${getTaskRows(user, trx`
        task.id = ${id}
        AND ${taskWriteScopePredicate(user, trx`task.staff_id`)}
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

/**
 * Requires an active staff account.
 * @param staffId - Assignee to check.
 * @param trx - Transaction owning the task change.
 * @example assertStaffActive(staffId, trx) // throws 404 when unavailable
 */
async function assertStaffActive(staffId: string, trx: typeof sql) {
  const staff = await trx<{ id: string }[]>`
    SELECT
      staff.id
    FROM users staff
    INNER JOIN user_roles role ON role.id = staff.role_id
    INNER JOIN user_credentials credentials ON credentials.user_id = staff.id
    WHERE staff.id = ${staffId}
      AND role.name IN ('admin', 'project_manager', 'staff')
      AND credentials.status = 'active'
  `;
  if (!staff.length) throw new NotFoundError('Staff member not found');
}

/**
 * Requires the selected program.
 * @param programId - Selected program ID.
 * @param trx - Transaction owning the task change.
 * @example assertProgramExists(programId, trx)
 */
async function assertProgramExists(programId: string, trx: typeof sql) {
  const programs = await trx<{ id: string }[]>`
    SELECT id
    FROM programs
    WHERE id = ${programId}
    LIMIT 1
  `;
  if (!programs.length) throw new NotFoundError('Program not found');
}
