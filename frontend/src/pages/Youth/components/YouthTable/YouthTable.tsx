import type { ReactElement } from 'react';
import tableRefreshMessage from '../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../common/components/Table/Table';
import usePageMessageReporter, { type PageMessageChangeHandler } from '../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { ListSort, TableColumnDef } from '../../../../common/components/Table/Table.types';
import type { TablePreferences } from '../../../../common/features/Preferences/device/table/useTablePreferences';
import { YOUTH_TABLE_KEYS, type YouthFilters, type YouthProfile, type YouthSortKey } from '../../types';
import useYouthTableData from './hooks/useYouthTableData';

interface YouthTableProps {
  queryKey: readonly unknown[];
  columns: TableColumnDef<YouthProfile>[];
  filters: YouthFilters;
  selectedProfileId: string | null;
  onRowSelect: (profile: YouthProfile) => void;
  preferences: Pick<TablePreferences<YouthSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  onMessageChange: PageMessageChangeHandler;
}

/**
 * Displays loaded Youth profiles and emits selection without owning the selected record.
 * @param props - Query prefix, applied filters, layout preferences, selected ID, and page callbacks.
 * @example <YouthTable queryKey={YOUTH_TABLE_QUERY_KEY} {...tableProps} selectedProfileId={selectedId} />
 */
export default function YouthTable({
  queryKey, columns, filters, preferences, selectedProfileId, onRowSelect, onMessageChange,
}: YouthTableProps): ReactElement {
  const tableData = useYouthTableData(queryKey, filters, preferences.sorting);
  const hasFilters = Boolean(
    filters.search || filters.programIds.length || filters.cycleIds.length || filters.schoolIds.length,
  );
  usePageMessageReporter(onMessageChange, tableData.error || tableData.nextPageError, { label: 'Retry', onClick: tableData.nextPageError ? tableData.retryNextPage : tableData.retry }, tableRefreshMessage(tableData.refreshNotice));

  return <Table
    enableColumnResizing
    ariaLabel="Youth profiles"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    data={tableData.rows}
    loading={tableData.loading}
    refreshing={tableData.refreshing}
    unavailable={tableData.error && !tableData.rows.length ? { title: 'Youth profiles unavailable', onRetry: tableData.retry } : undefined}
    emptyMessage={hasFilters
      ? 'No youth profiles match these filters'
      : 'No youth profiles found'}
    keyExtractor={profile => profile.id}
    selectedKey={selectedProfileId}
    onRowSelect={onRowSelect}
    sorting={preferences.sorting}
    sortableColumns={YOUTH_TABLE_KEYS}
    onSortingChange={next => preferences.setSorting(next as ListSort<YouthSortKey>)}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
    hasNextPage={tableData.hasNextPage}
    loadingNextPage={tableData.loadingNextPage}
    nextPageUnavailable={tableData.nextPageError ? { onRetry: tableData.retryNextPage } : undefined}
    onLoadNextPage={tableData.loadNextPage}
  />;
}
