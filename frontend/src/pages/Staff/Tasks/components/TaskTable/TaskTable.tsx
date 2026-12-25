import Table from '../../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import useTaskTableData from './hooks/useTaskTableData';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useTaskSelection from '../../hooks/selection/useTaskSelection';
import type { Task, TaskFilters } from '../../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';
import { taskSortKeySchema, type TaskSortKey } from '../../../../../../../backend/src/features/staff/tasks/table/contracts/taskTable.schemas';

interface TaskTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Task>[];
  filters: TaskFilters;
  today: string;
  preferences: ReturnType<typeof useTablePreferences<TaskSortKey>>;
  selection: Pick<ReturnType<typeof useTaskSelection>, 'selectedTaskId' | 'selectTask'>;
  ready?: boolean;
}

/**
 * Displays complete filtered task rows.
 * @param props - Table preferences and row selection.
 * @example <TaskTable {...tableProps} />
 */
export default function TaskTable({
  queryKey, columns, filters, today, preferences, selection, ready = true,
}: TaskTableProps) {
  const query = useTaskTableData(queryKey, filters, preferences.sorting, today, ready);
  const hasFilters = Boolean(filters.search)
    || filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0
    || filters.statuses.length > 0;

  return <Table
    enableColumnResizing
    label="Tasks"
    columns={columns}
    columnVisibility={preferences.columnVisibility}
    onColumnVisibilityChange={preferences.setColumnVisibility}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedTaskId}
    onRowSelect={selection.selectTask}
    sorting={preferences.sorting}
    sortableColumns={taskSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnSizing={preferences.columnSizing}
    onColumnSizingChange={preferences.setColumnSizing}
  />;
}
