import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorRequest } from '../../../../../../query/types';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { ProgramFilters } from '../../../types';
import type { ProgramSortKey, ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';

/**
 * Loads one paginated slice of programs in the requested table order.
 * @param filters - Assigned-program scope applied by the page.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getProgramTableData({ assignedOnly: true }, { signal }, { key: 'title', direction: 'asc' })
 */
export function getProgramTableData(
  filters: ProgramFilters,
  opts: RequestOptions | undefined,
  pagination: CursorRequest<ProgramSortKey>,
): Promise<CursorPage<ProgramTableRow>> {
  const params = new URLSearchParams({
    sort: pagination.key,
    direction: pagination.direction,
  });
  if (filters.assignedOnly) params.set('scope', 'assigned');
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  const path = `/programs/list?${params}`;
  return apiClient.get<CursorPage<ProgramTableRow>>(path, opts);
}
