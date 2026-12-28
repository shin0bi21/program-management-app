import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { Account, AccountFilters } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import type { AccountSortKey } from '../../../../../../../../backend/src/features/admin/accounts/table/contracts/accountTable.schemas';

/**
 * Loads one filtered account page in the requested table order.
 * @param filters - Applied account search, role, and status selections.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getUserTableData(filters, { signal }, { key: 'name', direction: 'asc' }) // { rows, nextCursor }
 */
export function getUserTableData(
  filters: AccountFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<AccountSortKey>,
): Promise<CursorPage<Account>> {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.roles.length) params.set('roles', filters.roles.join(','));
  if (filters.statuses.length) params.set('statuses', filters.statuses.join(','));

  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  return apiClient.get<CursorPage<Account>>(`/accounts?${params}`, opts);
}
