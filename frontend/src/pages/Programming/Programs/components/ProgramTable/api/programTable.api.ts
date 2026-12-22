import { apiClient, type RequestOptions } from '../../../../../../http/client';
import type { ProgramScope } from '../../../../../../../../backend/src/common/contracts/programScope.schemas';
import type { CursorPage } from '../../../../../../../../backend/src/common/contracts/validation/queryParams';
import type { ProgramTableRow } from '../../../../../../../../backend/src/features/programming/programs/table/contracts/programTable.schemas';

/**
 * Loads one page of programs in the server's default title order.
 * @param scope - Assignment scope selected by the page.
 * @param opts - Request cancellation options.
 * @param cursor - Continuation token returned by the previous page.
 * @example getProgramTableData('assigned', { signal }, cursor)
 */
export function getProgramTableData(
  scope: ProgramScope | undefined,
  opts: RequestOptions | undefined,
  cursor?: string | null,
): Promise<CursorPage<ProgramTableRow>> {
  const params = new URLSearchParams();
  if (scope) params.set('scope', scope);
  if (cursor) params.set('cursor', cursor);

  const query = params.toString();
  return apiClient.get<CursorPage<ProgramTableRow>>(query ? `/programs/list?${query}` : '/programs/list', opts);
}
