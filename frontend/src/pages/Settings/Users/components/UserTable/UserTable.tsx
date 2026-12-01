import tableRefreshMessage from '../../../../../common/components/Table/tableRefreshMessage';
import Table from '../../../../../common/components/Table/Table';
import usePageMessageReporter, { type PageMessageChangeHandler } from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { USER_TABLE_KEYS, type User, type UserFilters, type UserSortKey } from '../../types';
import type { ListSort } from '../../../../../common/components/Table/Table.types';
import type { UserPreferences } from '../../hooks/preferences/useUserPreferences';
import useUserTableData from './hooks/useUserTableData';

interface UserTableProps {
  queryKey: readonly unknown[];
  filters: UserFilters | null;
  columns: TableColumnDef<User>[];
  preferences: Pick<UserPreferences['table'], 'hiddenColumns' | 'sorting' | 'setSorting' | 'columnWidths' | 'setColumnWidths'>;
  onMessageChange?: PageMessageChangeHandler;
}

export default function UserTable(props: UserTableProps) {
  const { preferences } = props;
  const tableData = useUserTableData(props.queryKey, props.filters, preferences.sorting);
  const hasFilters = Boolean(props.filters?.search || props.filters?.roles?.length || props.filters?.statuses?.length);
  usePageMessageReporter(props.onMessageChange, tableData.error || tableData.nextPageError, { label: 'Retry', onClick: tableData.nextPageError ? tableData.retryNextPage : tableData.retry }, tableRefreshMessage(tableData.refreshNotice));
  return <Table
    enableColumnResizing
    ariaLabel="Accounts"
    columns={props.columns}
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
