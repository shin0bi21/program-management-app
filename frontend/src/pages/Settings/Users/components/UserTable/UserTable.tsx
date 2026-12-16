import Table from '../../../../../common/components/Table/Table';
import type { ListSort, TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { USER_TABLE_KEYS, type User, type UserFilters, type UserSortKey } from '../../types';
import useUserTableData from './hooks/useUserTableData';

interface UserTableProps {
  queryKey: readonly unknown[];
  filters: UserFilters;
  columns: TableColumnDef<User>[];
  preferences: {
    hiddenColumns: string[];
    sorting: ListSort<UserSortKey>;
    setSorting: (sorting: ListSort<UserSortKey>) => void;
    columnWidths: Record<string, number>;
    setColumnWidths: (widths: Record<string, number>) => void;
  };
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
}: UserTableProps) {
  const query = useUserTableData(queryKey, filters, preferences.sorting);
  const hasFilters = Boolean(filters.search || filters.roles.length || filters.statuses.length);

  return <Table
    enableColumnResizing
    label="Accounts"
    columns={columns}
    hiddenColumnKeys={preferences.hiddenColumns}
    query={query}
    filtered={hasFilters}
    sorting={preferences.sorting}
    sortableColumns={USER_TABLE_KEYS}
    onSortingChange={preferences.setSorting}
    columnWidths={preferences.columnWidths}
    onColumnWidthsChange={preferences.setColumnWidths}
  />;
}
