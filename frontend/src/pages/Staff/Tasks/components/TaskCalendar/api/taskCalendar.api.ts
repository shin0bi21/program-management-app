import type { DateRange } from '../../../../../../common/utils/dateRange';
import { apiClient, type RequestOptions } from '../../../../../../http/client';
import { applyTaskFilters } from '../../../api/tasks.api';
import type { Task, TaskFilters } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

/**
 * Loads complete tasks intersecting an inclusive calendar range and applied filters.
 * @param filters - Applied page controls shared with the table.
 * @param range - Inclusive YYYY-MM-DD viewport bounds; the backend intersects selected cycles.
 * @param opts - Request cancellation options supplied by the calendar buffer.
 * @example getTasksCalendarData(filters, { start: '2026-08-10', end: '2026-08-12' }, { signal })
 */
export function getTasksCalendarData(
  filters: TaskFilters,
  range: DateRange,
  opts?: RequestOptions,
): Promise<Task[]> {
  const params = new URLSearchParams({ ...range });
  applyTaskFilters(params, filters);

  return apiClient.get<Task[]>(`/tasks/calendar?${params}`, opts);
}
