import type { ReactElement } from 'react';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { TableColumnDef, ListSort } from '../../../../../common/components/Table/Table.types';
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
  usePageMessageReporter(undefined, query.error || query.nextPageError, { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry }, tableRefreshMessage(query.refreshNotice));
  const hasFilters = filters.cycleIds.length > 0
    || filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0
    || filters.statuses.length > 0;

  return <Table
    enableColumnResizing
    ariaLabel="Tasks"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    data={query.rows}
    loading={query.loading}
    refreshing={query.refreshing}
    unavailable={query.error && !query.rows.length ? { title: 'Tasks unavailable', onRetry: query.retry } : undefined}
    emptyMessage={filters.search || hasFilters ? 'No tasks match these filters' : 'No tasks assigned'}
    keyExtractor={task => task.id}
    selectedKey={selection.selectedTaskId}
    onRowSelect={selection.selectTask}
    sorting={preferences.sorting}
    sortableColumns={TASK_TABLE_KEYS}
    onSortingChange={next => preferences.setSorting(next as ListSort<TaskSortKey>)}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
    hasNextPage={query.hasNextPage}
    loadingNextPage={query.loadingNextPage}
    nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
    onLoadNextPage={query.loadNextPage}
  />;
}
