import type { ReactElement } from 'react';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter, { type PageMessageChangeHandler } from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { TableColumnDef, ListSort } from '../../../../../common/components/Table/Table.types';
import type { TaskPreferences } from '../../hooks/preferences/useTaskPreferences';
import type { TaskSelection } from '../../hooks/selection/useTaskSelection';
import { TASK_TABLE_KEYS, type Task, type TasksFilters, type TaskSortKey } from '../../types';
import useTaskTableData from './hooks/useTaskTableData';

interface TaskTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Task>[];
  filters: TasksFilters;
  today: string;
  controls: Pick<TaskPreferences['table'], 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  selection: Pick<TaskSelection, 'selectedTaskId' | 'selectTask'>;
  onMessageChange?: PageMessageChangeHandler;
}

/**
 * Displays complete filtered task rows.
 * @param props - table controls, selection, and page-message reporting.
 * @example <TaskTable {...tableProps} />
 */
export default function TaskTable({
  queryKey, columns, filters, today, controls, selection, onMessageChange,
}: TaskTableProps): ReactElement {
  const query = useTaskTableData(queryKey, filters, controls.sorting, today);
  usePageMessageReporter(onMessageChange, query.error || query.nextPageError, { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry }, tableRefreshMessage(query.refreshNotice));
  const hasFilters = filters.staffIds.length > 0
    || filters.programIds.length > 0
    || filters.categories.length > 0
    || filters.statuses.length > 0;

  return <Table
    enableColumnResizing
    ariaLabel="Tasks"
    columns={columns}
    hiddenColumnKeys={controls.hiddenColumns}
    data={query.rows}
    loading={query.loading}
    refreshing={query.refreshing}
    unavailable={query.error && !query.rows.length ? { title: 'Tasks unavailable', onRetry: query.retry } : undefined}
    emptyMessage={filters.search || hasFilters ? 'No tasks match these filters' : 'No tasks assigned'}
    keyExtractor={task => task.id}
    selectedKey={selection.selectedTaskId}
    onRowSelect={selection.selectTask}
    sorting={controls.sorting}
    sortableColumns={TASK_TABLE_KEYS}
    onSortingChange={next => controls.setSorting(next as ListSort<TaskSortKey>)}
    columnWidths={controls.columnWidths}
    onColumnWidthsChange={controls.setColumnWidths}
    hasNextPage={query.hasNextPage}
    loadingNextPage={query.loadingNextPage}
    nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
    onLoadNextPage={query.loadNextPage}
  />;
}
