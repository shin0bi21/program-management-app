import { useQuery } from '@tanstack/react-query';

import {
  referenceDataKeys,
  useCycleReferences,
  type ReferenceDataQuery,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import { getSessionReferenceData, type SessionReferenceData } from '../../api/sessions.api';

export interface SessionReferences {
  sessionData: ReferenceDataQuery<SessionReferenceData>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
}

/**
 * Supplies shared session scheduling programs, types, and cycles.
 * @example const { sessionData, cycleData } = useSessionReferenceData()
 */
export default function useSessionReferenceData(): SessionReferences {
  const sessionData = useQuery({
    queryKey: referenceDataKeys.sessionScheduling,
    queryFn: ({ signal }) => getSessionReferenceData({ signal }),
  });
  const cycleData = useCycleReferences();

  return { sessionData, cycleData };
}
