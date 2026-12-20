import { sql } from '../../../../../common/db/client.ts';
import { ConflictError, type ConstraintErrors } from '../../../../../common/errors.ts';
import { staffReadScope, staffWriteScope } from '../../../../../common/policies/staff.policies.ts';
import { deleteData, saveData, upsertRecord } from '../../../../../common/services/dataService.ts';
import { referenceLabel } from '../../../../../common/services/referenceOptions.ts';
import type { AccessTokenPayload } from '../../../../../common/types/auth.ts';
import { normalizeSearch } from '../../../../../common/utils/normalizeSearch.ts';
import { resolveCycleDateRange } from '../../../../programming/programs/services/cycles/cycleDateRange.ts';
import { HOURS_CATEGORY_OPTIONS } from '../../../hours/common/contracts/hours.schemas.ts';
import { assertStaffActive } from '../../../staffChecks.ts';
import {
  TASK_SCHEDULE_OPTIONS,
  TASK_STATUS_OPTIONS,
  type SetTaskInput,
  type SetTaskPlacementInput,
  type Task,
  type TaskFilters,
  type TaskStatus,
} from '../contracts/task.schemas.ts';

const TASK_CONSTRAINTS: ConstraintErrors = {
  time_entries_task_id_fkey: 'Task cannot be deleted because hours have been logged',
};

const categoryLabel = referenceLabel(HOURS_CATEGORY_OPTIONS, sql`task.category`);
const statusLabel = referenceLabel(TASK_STATUS_OPTIONS, sql`task.status`);

/** Text a task search matches against, including the displayed category label. */
const taskSearchValue = sql`CONCAT_WS(' ',
  task.title,
  task.details,
  program.title,
  staff.first_name,
  staff.last_name,
  ${categoryLabel}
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
export function getTaskRows(user: AccessTokenPayload, appliedFilters = sql`TRUE`, query = sql) {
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

      ${categoryLabel} AS category_label,
      ${taskSchedule} AS schedule,
      ${scheduleLabel} AS schedule_label,
      ${statusLabel} AS status_label,
      ${staffWriteScope(user, 'write:tasks', query`task.staff_id`)} AS writable
    FROM tasks task
    INNER JOIN users staff ON staff.id = task.staff_id
    INNER JOIN programs program ON program.id = task.program_id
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
 * Limits the selected cycle dates to the requested range.
 * @param query - Validated cycle selections and optional paired date bounds.
 * @example resolveTaskDateRange(query) // intersected dates, or null
 */
export async function resolveTaskDateRange(query: Pick<TaskFilters, 'cycleIds'> & { start?: string; end?: string }) {
  // 1. Find the selected cycle dates.
  const cycles = await resolveCycleDateRange(sql, query.cycleIds);
  if (!cycles) return null;

  // 2. Keep the dates within the requested range.
  const start = query.start && query.start > cycles.start ? query.start : cycles.start;
  const end = query.end && query.end < cycles.end ? query.end : cycles.end;

  return start <= end ? { start, end } : null;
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
