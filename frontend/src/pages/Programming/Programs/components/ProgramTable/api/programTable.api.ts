import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { ProgramScope } from '../../../../../../../../backend/src/common/contracts/programScope.schemas';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { ProgramSortKey, ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';

/**
 * Loads one page of programs in the requested table order.
 * @param scope - Assignment scope selected by the page.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getProgramTableData('assigned', { signal }, { key: 'title', direction: 'asc' })
 */
export function getProgramTableData(
  scope: ProgramScope | undefined,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<ProgramSortKey>,
): Promise<CursorPage<ProgramTableRow>> {
  const params = new URLSearchParams();
  if (scope) params.set('scope', scope);

  params.set('sort', pagination.key);
  params.set('direction', pagination.direction);
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  return apiClient.get<CursorPage<ProgramTableRow>>(`/programs?${params}`, opts);
}
