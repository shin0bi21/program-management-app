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
 * Program access scoping is enforced by the backend policy.
 * @example const { programData, schoolData } = useYouthReferenceData()
 */
export default function useYouthReferenceData(): YouthReferences {
  const programData = useProgramReferences({ assignedOnly: true });
  const cycleData = useCycleReferences();
  const schoolData = useSchoolReferences();

  return { programData, cycleData, schoolData };
}
