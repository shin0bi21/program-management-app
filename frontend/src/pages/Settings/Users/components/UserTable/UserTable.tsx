import type { ReactElement } from 'react';
import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { ListSort, TableColumnDef } from '../../../../../common/components/Table/Table.types';
import type { TablePreferences } from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import { USER_TABLE_KEYS, type User, type UserFilters, type UserSortKey } from '../../types';
import useUserTableData from './hooks/useUserTableData';

interface UserTableProps {
  queryKey: readonly unknown[];
  filters: UserFilters;
  columns: TableColumnDef<User>[];
  preferences: Pick<TablePreferences<UserSortKey>, 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
}

/**
 * Displays paginated account rows with device-saved column preferences and error reporting.
 * @param props - Query scope, applied filters, table columns, and device preferences.
 * @example <UserTable queryKey={['accounts', 'table']} filters={filters} columns={columns} preferences={tablePreferences} />
 */
export default function UserTable({
  queryKey,
  filters,
  columns,
  preferences,
}: UserTableProps): ReactElement {
  const tableData = useUserTableData(queryKey, filters, preferences.sorting);
  const hasFilters = Boolean(filters.search || filters.roles.length || filters.statuses.length);

  usePageMessageReporter(
    undefined,
    tableData.error || tableData.nextPageError,
    { label: 'Retry', onClick: tableData.nextPageError ? tableData.retryNextPage : tableData.retry },
    tableRefreshMessage(tableData.refreshNotice),
  );

  return <Table
    enableColumnResizing
    ariaLabel="Accounts"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    data={tableData.rows}
    loading={tableData.loading}
    refreshing={tableData.refreshing}
    unavailable={tableData.error && !tableData.rows.length ? { title: 'Accounts unavailable', onRetry: tableData.retry } : undefined}
    emptyMessage={hasFilters ? 'No accounts match these filters' : 'No accounts found'}
    keyExtractor={account => account.id}
    sorting={preferences.sorting}
    sortableColumns={USER_TABLE_KEYS}
    onSortingChange={sorting => preferences.setSorting(sorting as ListSort<UserSortKey>)}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
    hasNextPage={tableData.hasNextPage}
    loadingNextPage={tableData.loadingNextPage}
    nextPageUnavailable={tableData.nextPageError ? { onRetry: tableData.retryNextPage } : undefined}
    onLoadNextPage={tableData.loadNextPage}
  />;
}
