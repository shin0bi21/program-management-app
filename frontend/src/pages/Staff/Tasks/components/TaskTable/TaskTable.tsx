import Table from '../../../../../common/components/Table/Table';
import type { ListSort, TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { TASK_TABLE_KEYS, type Task, type TaskFilters, type TaskSortKey } from '../../types';
import useTaskTableData from './hooks/useTaskTableData';

interface TaskTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Task>[];
  filters: TaskFilters;
  today: string;
  preferences: {
    hiddenColumns: string[];
    sorting: ListSort<TaskSortKey>;
    setSorting: (sorting: ListSort<TaskSortKey>) => void;
    columnWidths: Record<string, number>;
    setColumnWidths: (widths: Record<string, number>) => void;
  };
  selection: {
    selectedTaskId: Task['id'] | null;
    selectTask: (task: Task) => void;
  };
}

/**
 * Displays complete filtered task rows.
 * @param props - Table preferences and row selection.
 * @example <TaskTable {...tableProps} />
 */
export default function TaskTable({
  queryKey, columns, filters, today, preferences, selection,
}: TaskTableProps) {
  const query = useTaskTableData(queryKey, filters, preferences.sorting, today);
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
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedTaskId}
    onRowSelect={selection.selectTask}
    sorting={preferences.sorting}
    sortableColumns={TASK_TABLE_KEYS}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
