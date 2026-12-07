import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { getSessionRoster } from '../../api/sessions.api';
import type { SessionRosterMember } from '../../types';

/**
 * Loads attendance from the session roster endpoint, shared by the dashboard and editors.
 * An absent session disables loading; the caller owns empty and unavailable states.
 * @example useSessionRoster('session-1') // cached roster and request state for session-1
 */
export default function useSessionRoster(
  sessionId: string | undefined,
  queryKey: readonly unknown[] = ['sessions'],
): UseQueryResult<SessionRosterMember[]> {
  return useQuery({
    queryKey: [...queryKey, sessionId, 'roster'],
    queryFn: ({ signal }) => getSessionRoster(sessionId!, { signal }),
    enabled: sessionId !== undefined,
  });
}
