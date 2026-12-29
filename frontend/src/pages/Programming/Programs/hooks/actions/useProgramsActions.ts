import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import { replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import { setProgram, setProgramCycles } from '../../api/programs.api';
import type { SetProgramInput, Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import ProgramModal from '../../components/ProgramModal/ProgramModal';
import ProgramCyclesModal from '../../components/ProgramCyclesModal/ProgramCyclesModal';
import ManageEnrollmentsModal from '../../components/ManageEnrollmentsModal/ManageEnrollmentsModal';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { setProgramEnrollments } from '../../api/programCycleAssignments.api';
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
  const openModal = useOpenModal();

  const saveProgram = useCallback(async (data: SetProgramInput, program?: Program) => {
    const result = await setProgram(data, program?.id);

    if (program) {
      replaceInfiniteListRow(queryClient, programTableQueryKey, result.program);
      onProgramSynced(result.program);
      void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programCategories(program.id) });
      syncProgramCycleAssignmentChanges(queryClient, result);
    } else {
      void queryClient.invalidateQueries({ queryKey: programTableQueryKey });
    }

    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs() });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs('assigned') });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.sessionScheduling });
  }, [onProgramSynced, programTableQueryKey, queryClient]);

  const saveProgramCycles = useCallback(async (program: Program, cycleIds: CycleReference['id'][]) => {
    const saved = await setProgramCycles(program.id, cycleIds);
    syncProgramCycleAssignmentChanges(queryClient, saved, { refreshAssignments: true });
  }, [queryClient]);

  const addProgram = useCallback(() => {
    openModal(ProgramModal, { onSave: saveProgram });
  }, [openModal, saveProgram]);
  const editProgram = useCallback((program: Program) => {
    openModal(ProgramModal, { program, onSave: saveProgram });
  }, [openModal, saveProgram]);
  const manageProgramCycles = useCallback((program: Program) => {
    openModal(ProgramCyclesModal, { program, onSave: saveProgramCycles });
  }, [openModal, saveProgramCycles]);

  const manageEnrollments = useCallback((assignment: ProgramCycleAssignment) => {
    openModal(ManageEnrollmentsModal, {
      assignment,
      onSave: async (target, youthIds) => {
        const saved = await setProgramEnrollments(target, { youthIds });
        syncProgramCycleAssignmentChanges(queryClient, {
          updatedProgramCycles: [saved.programCycle],
          updatedYouth: saved.updatedYouth,
        });
      },
    });
  }, [openModal, queryClient]);

  return {
    addProgram,
    editProgram,
    manageProgramCycles,
    manageEnrollments,
    saveProgram,
    saveProgramCycles,
  };
}
