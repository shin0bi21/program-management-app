import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { Account } from '../../../../../../../../backend/src/features/admin/accounts/common/contracts/account.schemas';
import type { AccountTableQuery } from '../../../../../../../../backend/src/features/admin/accounts/table/contracts/accountTable.schemas';

/**
 * Loads one filtered account page in the requested table order.
 * @param query - Applied filters, sort, direction, and optional continuation cursor.
 * @param opts - Request cancellation options.
 * @example getUserTableData({ ...filters, sort: 'name', direction: 'asc' }, { signal }) // { rows, nextCursor }
 */
export function getUserTableData(
  query: AccountTableQuery,
  opts?: RequestOptions,
): Promise<CursorPage<Account>> {
  const params = new URLSearchParams({ sort: query.sort, direction: query.direction });
  if (query.cursor) params.set('cursor', query.cursor);
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.roles.length) params.set('roles', query.roles.join(','));
  if (query.statuses.length) params.set('statuses', query.statuses.join(','));

  return apiClient.get<CursorPage<Account>>(`/accounts?${params}`, opts);
}
