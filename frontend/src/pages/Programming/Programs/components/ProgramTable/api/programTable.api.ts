import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { ProgramTableQuery, ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';

/**
 * Loads one page of the user's accessible programs in the requested table order.
 * @param query - Sort, direction, and optional continuation cursor.
 * @param opts - Request cancellation options.
 * @example getProgramTableData({ sort: 'title', direction: 'asc' }, { signal })
 */
export function getProgramTableData(
  query: ProgramTableQuery,
  opts?: RequestOptions,
): Promise<CursorPage<ProgramTableRow>> {
  const params = new URLSearchParams({ sort: query.sort, direction: query.direction });
  if (query.cursor) params.set('cursor', query.cursor);

  return apiClient.get<CursorPage<ProgramTableRow>>(`/programs?${params}`, opts);
}
