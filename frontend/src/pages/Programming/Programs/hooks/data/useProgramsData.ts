import { useCycleReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { useProgramCycleAssignments } from './useProgramCycleAssignments';

/**
 * Supplies the cycle choices and assignment rows used by the program table and assignment editor.
 * @param canWritePrograms - Loads the full assignment collection for permitted editors.
 * @example const { cycleData, assignments } = useProgramsData(canWritePrograms)
 */
export default function useProgramsData(canWritePrograms: boolean) {
  const cycleData = useCycleReferences();
  const assignments = useProgramCycleAssignments(undefined, true, canWritePrograms);

  return { cycleData, assignments };
}
