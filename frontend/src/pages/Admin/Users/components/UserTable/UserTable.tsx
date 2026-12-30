import Table from '../../../../../common/components/Table/Table';
import type { AccountFilters } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import type { AccountSortKey } from '../../../../../../../backend/src/features/admin/accounts/table/contracts/accountTable.schemas';
import useUserTable, { type UseUserTableOptions } from './hooks/useUserTable';
import useUserTableData from './hooks/useUserTableData';
import type useTablePreferences from '../../../../../common/features/Preferences/device/table/useTablePreferences';
import type useAccountSelection from '../../hooks/selection/useAccountSelection';

interface UserTableProps extends UseUserTableOptions {
  queryKey: readonly unknown[];
  filters: AccountFilters;
  selection: Pick<ReturnType<typeof useAccountSelection>, 'selectedAccountId' | 'selectAccount'>;
  preferences: ReturnType<typeof useTablePreferences<AccountSortKey>>;
  ready?: boolean;
}

/**
 * Displays paginated account rows with device-saved column preferences and error reporting.
 * @param props - Query scope, applied filters, permissions, row actions, device preferences, and row selection.
 * @example <UserTable queryKey={['accounts', 'table']} filters={filters} canWrite isAdmin actions={actions} preferences={tablePreferences} selection={selection} />
 */
export default function UserTable({
  queryKey,
  filters,
  canWrite,
  isAdmin,
  actions,
  preferences,
  selection,
  ready = true,
}: UserTableProps) {
  const columns = useUserTable({ canWrite, isAdmin, actions });
  const query = useUserTableData(queryKey, filters, preferences.sorting, ready);
  const hasFilters = Boolean(filters.search || filters.roles.length || filters.statuses.length);

  return <Table
    label="Accounts"
    columns={columns}
    query={query}
    filtered={hasFilters}
    selectedKey={selection.selectedAccountId}
    onRowSelect={selection.selectAccount}
    state={preferences}
  />;
}
