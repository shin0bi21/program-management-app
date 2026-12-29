import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { ProgramSortKey, ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';

/**
 * Loads one page of the user's accessible programs in the requested table order.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getProgramTableData({ signal }, { key: 'title', direction: 'asc' })
 */
export function getProgramTableData(
  opts: RequestOptions | undefined,
  pagination: CursorRequest<ProgramSortKey>,
): Promise<CursorPage<ProgramTableRow>> {
  const params = new URLSearchParams({ sort: pagination.key, direction: pagination.direction });
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  return apiClient.get<CursorPage<ProgramTableRow>>(`/programs?${params}`, opts);
}
