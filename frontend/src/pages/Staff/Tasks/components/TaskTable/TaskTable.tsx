import Table from '../../../../../common/components/Table/Table';
import useTaskTable, { type UseTaskTableOptions } from './hooks/useTaskTable';
import useTaskTableData from './hooks/useTaskTableData';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useTaskSelection from '../../hooks/selection/useTaskSelection';
import type { Task, TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import type { TaskSortKey } from '../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';

interface TaskTableProps extends UseTaskTableOptions {
  queryKey: readonly unknown[];
  filters: TaskFilters;
  today: string;
  preferences: ReturnType<typeof useTablePreferences<TaskSortKey>>;
  selection: Pick<ReturnType<typeof useTaskSelection>, 'selectedTaskId' | 'selectTask'>;
  ready?: boolean;
}

/**
 * Displays complete filtered task rows.
 * @param props - Table preferences, permissions, row actions, and row selection.
 * @example <TaskTable {...tableProps} />
 */
export default function TaskTable({
  queryKey, canWrite, actions, filters, today, preferences, selection, ready = true,
}: TaskTableProps) {
  const columns = useTaskTable({ canWrite, actions });
  const query = useTaskTableData(queryKey, filters, preferences.sorting, today, ready);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0
    || filters.statuses.length > 0;

  return <Table
    label="Tasks"
    columns={columns}
    query={query}
    filtered={hasFilters}
    getRowTone={getTaskTone}
    selectedKey={selection.selectedTaskId}
    onRowSelect={selection.selectTask}
    state={preferences}
  />;
}

/** Marks overdue tasks red, as the calendar does. */
function getTaskTone(task: Task) {
  return task.schedule === 'overdue' ? 'danger' : undefined;
}
