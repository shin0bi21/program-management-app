import type { CycleReference, ProgramReference, SchoolReference } from '../../../../common/features/referenceData/api/referenceData.api';
import {
  useCycleReferences,
  useProgramReferences,
  useSchoolReferences,
  type ReferenceDataQuery,
} from '../../../../common/features/referenceData/hooks/useReferenceData';

export interface YouthReferences {
  programData: ReferenceDataQuery<ProgramReference[]>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
  schoolData: ReferenceDataQuery<SchoolReference[]>;
}

/**
 * Supplies the reference queries used by Youth filters and forms.
 * @param assignedOnly - Whether programs are limited to the current staff assignments.
 * @example const { programData, schoolData } = useYouthReferenceData(true)
 */
export default function useYouthReferenceData(assignedOnly: boolean): YouthReferences {
  const programData = useProgramReferences({ assignedOnly });
  const cycleData = useCycleReferences();
  const schoolData = useSchoolReferences();

  return { programData, cycleData, schoolData };
}
