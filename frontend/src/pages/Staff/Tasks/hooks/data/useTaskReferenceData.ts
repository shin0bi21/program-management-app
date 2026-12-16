import { useQuery } from '@tanstack/react-query';

import {
  useCycleReferences,
  useProgramReferences,
  useStaffReferences,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getTaskReferenceData } from '../../api/tasks.api';

/**
 * Supplies shared staff, program, cycle, and task choices.
 * @example const { taskData, staffData, programData, cycleData } = useTaskReferenceData()
 */
export default function useTaskReferenceData() {
  const taskData = useQuery({
    queryKey: ['task-reference-data'],
    queryFn: ({ signal }) => getTaskReferenceData({ signal }),
  });

  const cycleData = useCycleReferences();
  const programData = useProgramReferences({ includeInternal: true });
  const staffData = useStaffReferences('tasks');
  return { taskData, staffData, programData, cycleData };
}
