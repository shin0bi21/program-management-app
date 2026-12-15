import type { ReactElement } from 'react';
import Table from '../../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import type { TablePreferences } from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { TaskSelection } from '../../hooks/selection/useTaskSelection';
import { TASK_TABLE_KEYS, type Task, type TaskFilters, type TaskSortKey } from '../../types';
import useTaskTableData from './hooks/useTaskTableData';

interface TaskTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Task>[];
  filters: TaskFilters;
  today: string;
  preferences: Pick<TablePreferences<TaskSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  selection: Pick<TaskSelection, 'selectedTaskId' | 'selectTask'>;
}

/**
 * Displays complete filtered task rows.
 * @param props - Table preferences and row selection.
 * @example <TaskTable {...tableProps} />
 */
export default function TaskTable({
  queryKey, columns, filters, today, preferences, selection,
}: TaskTableProps): ReactElement {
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
