import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CursorPage, CursorRequest } from '../../../../../../query/types';
import type { Program, ProgramFilters } from '../../../types';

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
  pagination: CursorRequest<'title'>,
): Promise<CursorPage<Program>> {
  const params = new URLSearchParams({
    sort: pagination.key,
    direction: pagination.direction,
  });
  if (filters.assignedOnly) params.set('scope', 'assigned');
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  const path = `/programs/list?${params}`;
  return opts
    ? apiClient.get<CursorPage<Program>>(path, opts)
    : apiClient.get<CursorPage<Program>>(path);
}
