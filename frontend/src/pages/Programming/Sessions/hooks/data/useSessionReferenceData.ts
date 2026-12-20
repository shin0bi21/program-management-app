import { useQuery } from '@tanstack/react-query';

import {
  referenceDataKeys,
  useCycleReferences,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getSessionReferenceData } from '../../api/sessions.api';

/**
 * Supplies shared session scheduling programs, types, and cycles.
 * @example const { sessionData, cycleData } = useSessionReferenceData()
 */
export default function useSessionReferenceData() {
  const sessionData = useSessionSchedulingReferences();
  const cycleData = useCycleReferences();

  return { sessionData, cycleData };
}

/** Loads the scheduling choices used by the route and an open session form. */
export function useSessionSchedulingReferences() {
  return useQuery({
    queryKey: referenceDataKeys.sessionScheduling,
    queryFn: ({ signal }) => getSessionReferenceData({ signal }),
  });
}
