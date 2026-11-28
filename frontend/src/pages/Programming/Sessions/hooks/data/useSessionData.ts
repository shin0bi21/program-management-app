import { useQuery } from '@tanstack/react-query';
import { getErrorMessage } from '../../../../../http/errors';
import { referenceDataKeys, useCycleReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { ProgramCycle } from '../../../../../common/features/programming/cycles/types';
import type { Program } from '../../../Programs/types';
import type { SessionType } from '../../types';
import { getSessionReferenceData } from '../../sessions.api';

export interface SessionData {
  programs: Program[];
  sessionTypes: SessionType[];
  referencesLoading: boolean;
  referencesError: string;
  cycles: ProgramCycle[];
  cyclesLoading: boolean;
  cyclesError: string;
}

/**
 * Loads shared session scheduling references and cycles for page controls and dialogs.
 * @example const data = useSessionData()
 */
export default function useSessionData(): SessionData {
  const references = useQuery({
    queryKey: referenceDataKeys.sessionScheduling,
    queryFn: ({ signal }) => getSessionReferenceData({ signal }),
  });
  const cycles = useCycleReferences();

  return {
    programs: references.data?.programs ?? [],
    sessionTypes: references.data?.sessionTypes ?? [],
    referencesLoading: references.isLoading,
    referencesError: references.error ? getErrorMessage(references.error, 'Could not load session options.') : '',
    cycles: cycles.data ?? [],
    cyclesLoading: cycles.isLoading,
    cyclesError: cycles.error ? getErrorMessage(cycles.error, 'Could not load cycles') : '',
  };
}
