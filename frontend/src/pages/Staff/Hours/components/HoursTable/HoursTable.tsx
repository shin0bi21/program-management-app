import type { ReactElement } from 'react';
import type { DateRange } from '../../../../../common/utils/dateRange';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { TableColumnDef, ListSort } from '../../../../../common/components/Table/Table.types';
import type { TablePreferences } from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type { HoursSelection } from '../../hooks/selection/useHoursSelection';
import { HOURS_TABLE_KEYS, type Hours, type HoursFilters, type HoursSortKey } from '../../types';
import useHoursTableData from './hooks/useHoursTableData';

interface HoursTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<Hours>[];
  filters: HoursFilters;
  dateRange: DateRange;
  preferences: Pick<TablePreferences<HoursSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  selection: Pick<HoursSelection, 'selectedRowId' | 'selectRow'>;
}

/**
 * Displays filtered Hours rows from the table query.
 * @example <HoursTable filters={filters} {...tableProps} />
 */
export default function HoursTable({
  queryKey, columns, filters, dateRange, preferences, selection,
}: HoursTableProps): ReactElement {
  const query = useHoursTableData(queryKey, filters, dateRange, preferences.sorting);
  usePageMessageReporter(undefined, query.error || query.nextPageError, { label: 'Retry', onClick: query.nextPageError ? query.retryNextPage : query.retry }, tableRefreshMessage(query.refreshNotice));

  return <Table
    enableColumnResizing
    ariaLabel="Hours entries"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    data={query.rows}
    loading={query.loading}
    refreshing={query.refreshing}
    unavailable={query.error && !query.rows.length ? { title: 'Hours unavailable', onRetry: query.retry } : undefined}
    keyExtractor={row => row.id}
    selectedKey={selection.selectedRowId}
    onRowSelect={selection.selectRow}
    sorting={preferences.sorting}
    sortableColumns={HOURS_TABLE_KEYS}
    onSortingChange={next => preferences.setSorting(next as ListSort<HoursSortKey>)}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
    hasNextPage={query.hasNextPage}
    loadingNextPage={query.loadingNextPage}
    nextPageUnavailable={query.nextPageError ? { onRetry: query.retryNextPage } : undefined}
    onLoadNextPage={query.loadNextPage}
    emptyMessage="No hours found"
  />;
}
