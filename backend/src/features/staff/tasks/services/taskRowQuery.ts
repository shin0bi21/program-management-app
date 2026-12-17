import { sql } from '../../../../common/db/client.ts';
import { staffWriteScope, staffReadScope } from '../../../../common/policies/staff.policies.ts';
import { getMatchingReferenceIds } from '../../../../common/services/referenceOptions.ts';
import type { AccessTokenPayload } from '../../../../common/types/auth.ts';
import { resolveCycleDateRange } from '../../../programming/programs/services/cycles/cycleDateRange.ts';
import type { SetTaskInput, TaskListQuery, TaskState } from '../../../../contracts/staff/tasks/task.schemas.ts';
import {
  TASK_CATEGORY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from './taskReferenceData.ts';
import { normalizeSearch } from '../../../../common/utils/normalizeSearch.ts';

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
      ${staffWriteScope(user, 'write:tasks', query`task.staff_id`)} AS writable
    FROM tasks task
    INNER JOIN users staff ON staff.id = task.staff_id
    INNER JOIN programs program ON program.id = task.program_id
    WHERE ${staffReadScope(user, query`task.staff_id`)}
      AND (${appliedFilters})
  `;
}

type TaskFilters = Pick<
  TaskListQuery,
  'staffIds' | 'programIds' | 'categories' | 'statuses' | 'search'
>;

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
    filters.push(sql`task.state = ANY(${sql.array(filterValues.statuses)}::text[])`);
  }
  if (filterValues.search) {
    const search = normalizeSearch(filterValues.search);
    const matchingCategories = getMatchingReferenceIds(TASK_CATEGORY_OPTIONS, filterValues.search);
    filters.push(sql`(
      CONCAT_WS(' ', task.title, task.details, program.title, staff.first_name, staff.last_name) ILIKE ${search} ESCAPE '\\'
      OR task.category::text = ANY(${sql.array(matchingCategories)}::text[])
    )`);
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
export async function resolveTaskDateRange(query: Pick<TaskListQuery, 'cycleIds' | 'start' | 'end'>) {
  // 1. Find the selected cycle dates.
  const cycles = await resolveCycleDateRange(sql, query.cycleIds);
  if (!cycles) return null;

  // 2. Keep the dates within the requested range.
  const start = query.start && query.start > cycles.start ? query.start : cycles.start;
  const end = query.end && query.end < cycles.end ? query.end : cycles.end;

  return start <= end ? { start, end } : null;
}
