import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { CycleReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import type { CursorPage, CursorRequest } from '../../../../../../query/types';

/**
 * Loads one paginated slice of program cycles in the requested table order.
 * @param opts - Request cancellation options.
 * @param pagination - Required sort, direction, and optional continuation cursor.
 * @example getCycleTableData({ signal }, { key: 'startsOn', direction: 'desc' })
 */
export function getCycleTableData(
  opts: RequestOptions | undefined,
  pagination: CursorRequest<'title' | 'startsOn'>,
): Promise<CursorPage<CycleReference>> {
  const params = new URLSearchParams({
    sort: pagination.key,
    direction: pagination.direction,
  });
  if (pagination.cursor) params.set('cursor', pagination.cursor);

  const path = `/cycles/list?${params}`;
  return opts
    ? apiClient.get<CursorPage<CycleReference>>(path, opts)
    : apiClient.get<CursorPage<CycleReference>>(path);
}
