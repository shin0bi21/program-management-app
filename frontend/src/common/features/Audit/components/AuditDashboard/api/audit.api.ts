import type { AuditEdit } from '../../../../../../../../backend/src/common/contracts/audit.schemas';
import { apiClient, type RequestOptions } from '../../../../../../http/client';

/**
 * Loads one record's edits, newest first.
 * @param resource - The record's API path, whose feature lists its edits under `/:id/audit`.
 * @param id - Record whose edits are requested.
 * @param opts - Request cancellation options from the consuming query.
 * @example getAuditEdits('youth', 'youth-1', { signal })
 */
export function getAuditEdits(resource: string, id: string, opts?: RequestOptions): Promise<AuditEdit[]> {
  return apiClient.get<AuditEdit[]>(`/${resource}/${id}/audit`, opts);
}
