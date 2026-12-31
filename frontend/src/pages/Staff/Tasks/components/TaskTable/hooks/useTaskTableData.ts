import { getTaskTableData } from '../api/taskTable.api';
import type { TableSortState } from '../../../../../../common/features/Preferences/device/table/useTablePreferences';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { Task, TaskFilters } from '../../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type { TaskSortKey } from '../../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';

/**
 * Loads complete task rows in the selected server order.
 * @param taskQueryKey - Page namespace for task queries.
 * @param filters - Applied page filters.
 * @param sorting - Selected TanStack sorting state.
 * @param today - Current local calendar date used to refresh the task schedule.
 * @example useTaskTableData(['tasks'], filters, sorting, today)
 */
export default function useTaskTableData(
  taskQueryKey: readonly unknown[],
  filters: TaskFilters,
  sorting: TableSortState<TaskSortKey>,
  today: string,
  enabled = true,
) {
  const [{ id: sort, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<Task>({
    enabled,
    ordering: { direction, getValue: task => getTaskSortValue(task, sort) },
    queryKey: [...taskQueryKey, 'table', filters, sorting, today],
    queryFn: ({ signal, pageParam }) => getTaskTableData(
      { ...filters, sort, direction, cursor: pageParam ?? undefined },
      { signal },
    ),
    errorMessage: 'Could not load tasks',
  });
}

/**
 * Supplies the server-compatible value for the selected task table order.
 * @param task - Complete saved task whose fields match the server's table order.
 * @param key - Selected table column.
 * @example getTaskSortValue(task, 'title') // lower-case title
 */
function getTaskSortValue(task: Task, key: TaskSortKey) {
  return {
    firstName: task.firstName.toLowerCase(),
    lastName: task.lastName.toLowerCase(),
    title: task.title.toLowerCase(),
    category: task.category,
    program: task.program.toLowerCase(),
    startDate: task.startDate,
    dueDate: task.dueDate,
    status: task.status,
  }[key];
}
