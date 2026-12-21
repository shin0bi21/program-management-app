import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import { applyTaskFilters } from '../../../api/tasks.api';
import type { Task, TaskFilters } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type { TaskSortKey } from '../../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';

/**
 * Loads one cursor page of complete tasks in server filter and sort order.
 * @param filters - Applied page controls shared with the calendar.
 * @param opts - Request cancellation options.
 * @param pagination - Server sort and optional continuation cursor; the server owns page size.
 * @example getTaskTableData(filters, { signal }, { key: 'dueDate', direction: 'asc' })
 */
export function getTaskTableData(
  filters: TaskFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<TaskSortKey>,
): Promise<CursorPage<Task>> {
  const params = new URLSearchParams({
    sort: pagination.key, direction: pagination.direction,
  });
  if (pagination.cursor) params.set('cursor', pagination.cursor);
  applyTaskFilters(params, filters);

  return apiClient.get<CursorPage<Task>>(`/tasks/list?${params}`, opts);
}
