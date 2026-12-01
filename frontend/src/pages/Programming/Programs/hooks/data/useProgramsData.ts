import { useProgramCycleAssignments } from './useProgramCycleAssignments';
import { useCycleReferences, useProgramReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';

interface ProgramsData {
  assignments: ReturnType<typeof useProgramCycleAssignments>;
  programData: ReturnType<typeof useProgramReferences>;
  cycleData: ReturnType<typeof useCycleReferences>;
}

/**
 * Supplies reference queries and assignment rows used by program statuses and editors.
 * @param canWritePrograms - Loads the full assignment collection for permitted editors.
 * @example const { programData, cycleData } = useProgramsData(canWritePrograms)
 */
export default function useProgramsData(canWritePrograms: boolean): ProgramsData {
  const programData = useProgramReferences({ assignedOnly: true });
  const cycleData = useCycleReferences();
  const assignments = useProgramCycleAssignments(undefined, true, canWritePrograms);

  return { programData, cycleData, assignments };
}
