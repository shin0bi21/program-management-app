import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { CycleReference } from '../../../../../../../backend/src/features/referenceData/contracts/referenceData.schemas';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import { setProgram, setProgramCycles } from '../../api/programs.api';
import type { SetProgramInput, Program } from '../../../../../../../backend/src/features/programming/programs/contracts/program.schemas';
import type { ProgramModalTarget } from '../../types';
import { syncProgramCycleAssignmentChanges } from './programCycleAssignmentCache';

interface UseProgramsActionsOptions {
  programTableQueryKey: readonly unknown[];
  onProgramSynced: (program: Program) => void;
}

/**
 * Saves programs and their cycle assignments and reconciles the affected queries.
 * @param options - Table cache key and callback for saved programs.
 * @example const actions = useProgramsActions({ programTableQueryKey, onProgramSynced })
 */
export default function useProgramsActions({
  programTableQueryKey,
  onProgramSynced,
}: UseProgramsActionsOptions) {
  const queryClient = useQueryClient();
  const [programTarget, setProgramTarget] = useState<ProgramModalTarget | null>(null);
  const [assignmentsTarget, setAssignmentsTarget] = useState<Program | null>(null);

  const addProgram = useCallback(() => setProgramTarget({ mode: 'add' }), []);
  const editProgram = useCallback((program: Program) => setProgramTarget({ mode: 'edit', program }), []);
  const closeProgramModal = useCallback(() => setProgramTarget(null), []);
  const manageProgramCycles = useCallback((program: Program) => setAssignmentsTarget(program), []);
  const closeAssignmentsModal = useCallback(() => setAssignmentsTarget(null), []);

  const saveProgram = useCallback(async (data: SetProgramInput) => {
    const isEdit = programTarget?.mode === 'edit';
    const result = isEdit
      ? await setProgram(data, programTarget.program.id)
      : await setProgram(data);

    if (isEdit) {
      replaceInfiniteListRow(queryClient, programTableQueryKey, result.program);
      onProgramSynced(result.program);
    } else {
      void queryClient.invalidateQueries({ queryKey: programTableQueryKey });
    }

    syncProgramCycleAssignmentChanges(queryClient, result);
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs() });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs('assigned') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.sessionScheduling });
  }, [onProgramSynced, programTableQueryKey, programTarget, queryClient]);

  const saveProgramCycles = useCallback(async (cycleIds: CycleReference['id'][]) => {
    if (!assignmentsTarget) return;

    const saved = await setProgramCycles(assignmentsTarget.id, cycleIds);
    syncProgramCycleAssignmentChanges(queryClient, saved);
  }, [assignmentsTarget, queryClient]);

  return {
    addProgram,
    editProgram,
    manageProgramCycles,
    programModal: { target: programTarget, close: closeProgramModal, save: saveProgram },
    assignmentsModal: { target: assignmentsTarget, close: closeAssignmentsModal, save: saveProgramCycles },
  };
}
