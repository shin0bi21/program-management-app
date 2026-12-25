import Table from '../../../../../common/components/Table/Table';
import type { TableColumnDef } from '../../../../../common/components/Table/Table.types';
import { accountSortKeySchema, type Account, type AccountFilters, type AccountSortKey } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import useUserTableData from './hooks/useUserTableData';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';

interface UserTableProps {
  queryKey: readonly unknown[];
  filters: AccountFilters;
  columns: TableColumnDef<Account>[];
  preferences: ReturnType<typeof useTablePreferences<AccountSortKey>>;
  ready?: boolean;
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
  ready = true,
}: UserTableProps) {
  const query = useUserTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(filters.search || filters.roles.length || filters.statuses.length);

  return <Table
    enableColumnResizing
    label="Accounts"
    columns={columns}
    columnVisibility={preferences.columnVisibility}
    onColumnVisibilityChange={preferences.setColumnVisibility}
    query={query}
    filtered={hasFilters}
    sorting={preferences.sorting}
    sortableColumns={accountSortKeySchema.options}
    onSortingChange={preferences.setSorting}
    columnSizing={preferences.columnSizing}
    onColumnSizingChange={preferences.setColumnSizing}
  />;
}
