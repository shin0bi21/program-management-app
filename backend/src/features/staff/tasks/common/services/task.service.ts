import { sql, type QuerySql, type TransactionSql } from '../../../../../common/db/client.ts';
import { ConflictError, ForbiddenError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { assertProgramChoice } from '../../../../../common/policies/program.policies.ts';
import { assertStaffChoice, staffReadScope, staffWriteScope } from '../../../../../common/policies/staff.policies.ts';
import { cycleOverlapFilter } from '../../../../../common/services/cycleFilter.ts';
import { transaction, insertRow, updateRow, deleteRow, lockRow, validateRow } from '../../../../../common/services/dataService.ts';
import { referenceLabel } from '../../../../../common/services/referenceOptions.ts';
import type { SessionUser } from '../../../../../common/types/auth.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import {
  TASK_SCHEDULE_OPTIONS,
  TASK_STATUS_OPTIONS,
  type SetTaskInput,
  type Task,
  type TaskFilters,
  type TaskStatus,
} from '../contracts/task.schemas.ts';

const TASK_TABLE = 'tasks';
const TASK_NOT_FOUND = 'Task not found';
const TASK_FORBIDDEN = 'You can only change your own tasks';
const TASK_CONSTRAINTS: ConstraintErrors = {
  fk_tasks_program_category: 'This category is not enabled for the selected program.',
};

const statusLabel = referenceLabel(TASK_STATUS_OPTIONS, sql`task.status`);

/** Text a task search matches against, including the displayed category label. */
const taskSearchValue = sql`CONCAT_WS(' ',
  task.title,
  task.details,
  program.title,
  staff.first_name,
  staff.last_name,
  category.name
)`;

/** Groups open tasks by their start and due dates. */
const taskSchedule = sql`
  CASE
    WHEN task.status <> 'open' THEN NULL
    WHEN task.start_date > CURRENT_DATE THEN 'upcoming'
    WHEN task.due_date < CURRENT_DATE THEN 'overdue'
    ELSE 'in_progress'
  END
`;
const scheduleLabel = referenceLabel(TASK_SCHEDULE_OPTIONS, taskSchedule);

/**
 * Builds canonical task rows within the user's readable staff scope.
 * @param user - User whose staff scope is always enforced.
 * @param appliedFilters - SQL filters supplied by the service.
 * @param query - Database client; pass trx inside a transaction.
 * @returns Complete rows with labels and policy-derived write access.
 * @example getTaskRows(user, appliedFilters, trx)
 */
export function getTaskRows(user: SessionUser, appliedFilters = sql`TRUE`, query: QuerySql = sql) {
  // 1. Read complete task records within the user's staff scope.
  return query<Task[]>`
    SELECT
      task.id,
      task.staff_id,
      task.title,
      task.program_id,
      task.category,
      task.start_date,
      task.due_date,
      task.status,
      task.details,

      staff.first_name,
      staff.last_name,

      program.title AS program,

      category.name AS category_label,
      ${taskSchedule} AS schedule,
      ${scheduleLabel} AS schedule_label,
      ${statusLabel} AS status_label,
      ${staffWriteScope(user, query`task.staff_id`)} AS writable
    FROM tasks task
    INNER JOIN users staff ON staff.id = task.staff_id
    INNER JOIN programs program ON program.id = task.program_id
    INNER JOIN program_categories category ON category.id = task.category
    WHERE ${staffReadScope(user, query`task.staff_id`)}
      AND (${appliedFilters})
  `;
}

/**
 * Builds filters for table and calendar items.
 * @param filterValues - Validated staff, program, category, status, and search selections.
 * @returns Combined SQL restrictions using the canonical task status.
 * @example buildTaskFilters(filterValues) // TRUE when no filters are selected
 */
export function buildTaskFilters(filterValues: TaskFilters) {
  // 1. Collect the selected filters.
  const filters = [];
  if (filterValues.staffIds.length) {
    filters.push(sql`task.staff_id = ANY(${sql.array(filterValues.staffIds)}::uuid[])`);
  }
  if (filterValues.programIds.length) {
    filters.push(sql`task.program_id = ANY(${sql.array(filterValues.programIds)}::uuid[])`);
  }
  if (filterValues.categories.length) {
    filters.push(sql`task.category::text = ANY(${sql.array(filterValues.categories)}::text[])`);
  }
  if (filterValues.statuses.length) {
    filters.push(sql`task.status = ANY(${sql.array(filterValues.statuses)}::text[])`);
  }
  if (filterValues.cycleIds.length) {
    filters.push(cycleOverlapFilter(filterValues.cycleIds, sql`task.start_date`, sql`task.due_date`));
  }
  if (filterValues.search) {
    filters.push(sql`${taskSearchValue} ILIKE ${normalizeSearch(filterValues.search)} ESCAPE '\\'`);
  }

  // 2. Apply the selected filters.
  let appliedFilters = sql`TRUE`;
  for (const filter of filters) {
    appliedFilters = sql`${appliedFilters} AND ${filter}`;
  }
  return appliedFilters;
}

/**
 * Creates an open task, or updates a task while keeping its status, and returns the saved record.
 * @param input - Complete task fields.
 * @param user - User whose write access, and access to a newly chosen program or staff member, are checked.
 * @param id - Existing task to update; omit to create. Unknown or unreadable IDs are 404, and read-only tasks are 403.
 * @example await setTask(input, user, taskId) // replaces the task's saved fields
 */
export function setTask(input: SetTaskInput, user: SessionUser, id?: string): Promise<Task> {
  return transaction(user.userId, async trx => {
    let previous: Task | undefined;
    if (id !== undefined) previous = await lockTask(trx, id, user);
    await assertProgramChoice(user, input.programId, previous?.programId, trx);
    await assertStaffChoice(user, input.staffId, previous?.staffId, trx);

    const row = id === undefined
      ? await insertRow(trx, TASK_TABLE, { ...input, status: 'open' })
      : await updateRow(trx, TASK_TABLE, input, id);
    return validateRow(await getTaskRows(user, trx`task.id = ${row.id}`, trx), TASK_TABLE);
  }, TASK_CONSTRAINTS);
}

/**
 * Reopens or closes a task and returns its saved record.
 * @param id - Task to change.
 * @param status - Requested status.
 * @param user - User whose write access is checked.
 * @example setTaskStatus(taskId, 'closed', user)
 */
export function setTaskStatus(id: string, status: TaskStatus, user: SessionUser) {
  return transaction(user.userId, async trx => {
    const previous = await lockTask(trx, id, user);

    // 1. Check the requested status.
    if (status === previous.status) {
      throw new ConflictError('Task already has the requested status');
    }

    // 2. Save the task status.
    const row = await updateRow(trx, TASK_TABLE, { status }, id);
    return validateRow(await getTaskRows(user, trx`task.id = ${row.id}`, trx), TASK_TABLE);
  }, TASK_CONSTRAINTS);
}

/**
 * Deletes a task the user may write; unknown or unreadable tasks are 404, and read-only tasks are 403.
 * @param id - Task to delete.
 * @param user - User whose write access is checked.
 * @example deleteTask(taskId, user)
 */
export async function deleteTask(id: string, user: SessionUser) {
  await transaction(user.userId, async trx => {
    await lockTask(trx, id, user);
    await deleteRow(trx, TASK_TABLE, id);
  }, TASK_CONSTRAINTS);
}

/**
 * Locks and reads one task the user may write; missing or unreadable rows are 404, and read-only rows are 403.
 * @example const task = await lockTask(trx, taskId, user)
 */
async function lockTask(trx: TransactionSql, taskId: string, user: SessionUser) {
  const task = await lockRow(trx, TASK_TABLE, taskId, () => getTaskRows(user, trx`task.id = ${taskId}`, trx), TASK_NOT_FOUND);
  if (!task.writable) throw new ForbiddenError(TASK_FORBIDDEN);

  return task;
}
