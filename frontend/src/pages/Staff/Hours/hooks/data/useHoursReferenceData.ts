import { useQuery } from '@tanstack/react-query';

import {
  useCycleReferences,
  useProgramReferences,
  useStaffReferences,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getHoursReferenceData } from '../../api/hours.api';

/**
 * Supplies shared staff, program, cycle, and Hours reference queries.
 * @example const { staffData, cycleData } = useHoursReferenceData()
 */
export default function useHoursReferenceData() {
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
