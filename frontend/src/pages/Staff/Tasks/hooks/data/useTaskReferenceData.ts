import { useQuery } from '@tanstack/react-query';

import {
  useCycleReferences,
  useProgramReferences,
  useStaffReferences,
  type ReferenceDataQuery,
} from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { getTaskReferenceData, type TaskReferenceData } from '../../api/tasks.api';
import type { CycleReference, ProgramReference, StaffReference } from '../../../../../common/features/referenceData/api/referenceData.api';

export interface TaskReferences {
  taskData: ReferenceDataQuery<TaskReferenceData>;
  staffData: ReferenceDataQuery<StaffReference[]>;
  programData: ReferenceDataQuery<ProgramReference[]>;
  cycleData: ReferenceDataQuery<CycleReference[]>;
}

/**
 * Supplies shared staff, program, cycle, and task choices.
 * @example const { taskData, staffData, programData, cycleData } = useTaskReferenceData()
 */
export default function useTaskReferenceData(): TaskReferences {
  const taskData = useQuery({
    queryKey: ['task-reference-data'],
    queryFn: ({ signal }) => getTaskReferenceData({ signal }),
  });

  const cycleData = useCycleReferences();
  const programData = useProgramReferences({ includeInternal: true });
  const staffData = useStaffReferences('tasks');
  return { taskData, staffData, programData, cycleData };
}
