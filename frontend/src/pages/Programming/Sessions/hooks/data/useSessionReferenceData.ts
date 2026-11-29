import { useQuery } from '@tanstack/react-query';

import {
  referenceDataKeys,
  useCycleReferences,
  type ReferenceDataQuery,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import { getSessionReferenceData, type SessionReferenceData } from '../../api/sessions.api';

export interface SessionReferences {
  sessionOptions: ReferenceDataQuery<SessionReferenceData>;
  cycles: ReferenceDataQuery<CycleReference[]>;
}

/**
 * Supplies shared session scheduling programs, types, and cycles.
 * @example const { sessionOptions, cycles } = useSessionReferenceData()
 */
export default function useSessionReferenceData(): SessionReferences {
  const sessionOptions = useQuery({
    queryKey: referenceDataKeys.sessionScheduling,
    queryFn: ({ signal }) => getSessionReferenceData({ signal }),
  });
  const cycles = useCycleReferences();

  return {
    sessionOptions,
    cycles,
  };
}
