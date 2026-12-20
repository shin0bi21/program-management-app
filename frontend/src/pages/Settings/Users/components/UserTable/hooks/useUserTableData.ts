import type { ListSort } from '../../../../../../common/components/Table/Table.types';
import useInfiniteListQuery from '../../../../../../query/hooks/useInfiniteListQuery';
import type { Account, AccountFilters, AccountSortKey } from '../../../../../../../../backend/src/features/settings/accounts/common/contracts/account.schemas';
import { getUserTableData } from '../api/userTable.api';

/**
 * Loads account rows for the selected filters and server-compatible order.
 * @param queryKey - List-only cache scope for the account table.
 * @param filters - Applied account filters.
 * @param sorting - Selected account column and direction.
 * @example useUserTableData(['accounts', 'table'], filters, sorting) // paginated account rows
 */
export default function useUserTableData(
  queryKey: readonly unknown[],
  filters: AccountFilters,
  sorting: ListSort<AccountSortKey>,
) {
  return useInfiniteListQuery<Account>({
    ordering: {
      direction: sorting.direction,
      getValue: account => getUserSortValue(account, sorting.key),
    },
    queryKey: [...queryKey, filters, sorting],
    queryFn: ({ signal, pageParam }) =>
      getUserTableData(filters, { signal }, { ...sorting, cursor: pageParam }),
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
