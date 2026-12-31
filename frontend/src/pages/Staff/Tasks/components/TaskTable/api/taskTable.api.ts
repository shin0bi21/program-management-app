import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import { applyTaskFilters } from '../../../api/tasks.api';
import type { Task } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type { TaskTableQuery } from '../../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';

/**
 * Loads one cursor page of complete tasks in server filter and sort order.
 * @param query - Applied filters, sort, direction, and optional continuation cursor; the server owns page size.
 * @param opts - Request cancellation options.
 * @example getTaskTableData({ ...filters, sort: 'dueDate', direction: 'asc' }, { signal })
 */
export function getTaskTableData(
  query: TaskTableQuery,
  opts?: RequestOptions,
): Promise<CursorPage<Task>> {
  const params = new URLSearchParams({ sort: query.sort, direction: query.direction });
  if (query.cursor) params.set('cursor', query.cursor);
  applyTaskFilters(params, query);

  return apiClient.get<CursorPage<Task>>(`/tasks?${params}`, opts);
}
