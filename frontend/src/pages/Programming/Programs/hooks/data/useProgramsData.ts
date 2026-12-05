import type { UseQueryResult } from '@tanstack/react-query';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import { useCycleReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { ProgramCycleAssignmentsState } from '../../types';
import { useProgramCycleAssignments } from './useProgramCycleAssignments';

export interface ProgramsData {
  assignments: ProgramCycleAssignmentsState;
  cycleData: UseQueryResult<CycleReference[]>;
}

/**
 * Supplies the cycle choices and assignment rows used by the program table and assignment editor.
 * @param canWritePrograms - Loads the full assignment collection for permitted editors.
 * @example const { cycleData, assignments } = useProgramsData(canWritePrograms)
 */
export default function useProgramsData(canWritePrograms: boolean): ProgramsData {
  const cycleData = useCycleReferences();
  const assignments = useProgramCycleAssignments(undefined, true, canWritePrograms);

  return { cycleData, assignments };
}
