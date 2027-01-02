import { useQuery } from '@tanstack/react-query';
import { getAuditEdits } from '../api/audit.api';

/**
 * Loads the selected record's edits, newest first.
 * After a save, reload them by invalidating `['audit', resource]`.
 * @param resource - The record's API path.
 * @param recordId - Selected record; null disables the request.
 * @example useAuditData('youth', 'youth-1').data?.length
 */
export default function useAuditData(resource: string, recordId: string | null) {
  return useQuery({
    queryKey: ['audit', resource, recordId],
    queryFn: ({ signal }) => getAuditEdits(resource, recordId!, { signal }),
    enabled: recordId !== null,
  });
}
