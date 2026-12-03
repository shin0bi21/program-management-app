import type { UseQueryResult } from '@tanstack/react-query';
import type { CycleReference, ProgramReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import { useCycleReferences, useProgramReferences } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import type { ProgramCycleAssignmentsState } from '../../types';
import { useProgramCycleAssignments } from './useProgramCycleAssignments';

export interface ProgramsData {
  assignments: ProgramCycleAssignmentsState;
  programData: UseQueryResult<ProgramReference[]>;
  cycleData: UseQueryResult<CycleReference[]>;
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
