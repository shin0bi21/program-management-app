import type { TableSortState } from '../../../../../../common/features/Preferences/device/table/useTablePreferences';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { Account, AccountFilters } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import type { AccountSortKey } from '../../../../../../../../backend/src/features/admin/accounts/table/contracts/accountTable.schemas';
import { getUserTableData } from '../api/userTable.api';

/**
 * Loads account rows for the selected filters and server-compatible order.
 * @param accountsQueryKey - Page namespace for account queries.
 * @param filters - Applied account filters.
 * @param sorting - Selected TanStack sorting state.
 * @example useUserTableData(['accounts'], filters, sorting) // paginated account rows
 */
export default function useUserTableData(
  accountsQueryKey: readonly unknown[],
  filters: AccountFilters,
  sorting: TableSortState<AccountSortKey>,
  enabled = true,
) {
  const [{ id: sort, desc }] = sorting;
  const direction = desc ? 'desc' : 'asc';

  return useInfiniteListQuery<Account>({
    enabled,
    ordering: {
      direction,
      getValue: account => getUserSortValue(account, sort),
    },
    queryKey: [...accountsQueryKey, 'table', filters, sorting],
    queryFn: ({ signal, pageParam }) => getUserTableData(
      { ...filters, sort, direction, cursor: pageParam ?? undefined },
      { signal },
    ),
    errorMessage: 'Could not load accounts',
  });
}

/**
 * Supplies the server-compatible value for the selected account sort column.
 * @param account - Complete saved account row.
 * @param key - Active table sort column.
 * @example getUserSortValue(account, 'email') // lowercase account email
 */
function getUserSortValue(account: Account, key: AccountSortKey) {
  return {
    name: `${account.firstName} ${account.lastName}`.toLowerCase(),
    email: account.email.toLowerCase(),
    role: account.role,
    status: account.status,
    createdAt: account.createdAt,
  }[key];
}
