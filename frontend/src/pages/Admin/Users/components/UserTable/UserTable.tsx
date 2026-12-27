import Table from '../../../../../common/components/Table/Table';
import type { AccountFilters, AccountSortKey } from '../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import useUserTable, { type UseUserTableOptions } from './hooks/useUserTable';
import useUserTableData from './hooks/useUserTableData';
import type useDevicePreferences from '../../../../../common/features/Preferences/device/hooks/useDevicePreferences/useDevicePreferences';

interface UserTableProps extends UseUserTableOptions {
  queryKey: readonly unknown[];
  filters: AccountFilters;
  preferences: ReturnType<typeof useDevicePreferences<AccountSortKey>>['table'];
  ready?: boolean;
}

/**
 * Displays paginated account rows with device-saved column preferences and error reporting.
 * @param props - Query scope, applied filters, permissions, row actions, and device preferences.
 * @example <UserTable queryKey={['accounts', 'table']} filters={filters} canWrite isAdmin actions={actions} preferences={tablePreferences} />
 */
export default function UserTable({
  queryKey,
  filters,
  canWrite,
  isAdmin,
  actions,
  preferences,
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
    state={preferences}
  />;
}
