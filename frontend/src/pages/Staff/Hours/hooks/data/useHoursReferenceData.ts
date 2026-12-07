import { useQuery } from '@tanstack/react-query';

import {
  useCycleReferences,
  useProgramReferences,
  useStaffReferences,
  type ReferenceDataQuery,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { CycleReference, ProgramReference, StaffReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import { getHoursReferenceData, type HoursReferenceData } from '../../api/hours.api';

export interface HoursReferences {
  hoursData: ReferenceDataQuery<HoursReferenceData>;
  staffData: ReferenceDataQuery<StaffReference[]>;
  programData: ReferenceDataQuery<ProgramReference[]>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
}

/**
 * Supplies shared staff, program, cycle, and Hours reference queries.
 * @example const { staffData, cycleData } = useHoursReferenceData()
 */
export default function useHoursReferenceData(): HoursReferences {
  const hoursData = useQuery({
    queryKey: ['hours-reference-data'],
    queryFn: ({ signal }) => getHoursReferenceData({ signal }),
  });
  const cycleData = useCycleReferences();
  const programData = useProgramReferences({ includeInternal: true });
  const staffData = useStaffReferences('hours');
  return {
    hoursData,
    staffData,
    programData,
    cycleData,
  };
}
