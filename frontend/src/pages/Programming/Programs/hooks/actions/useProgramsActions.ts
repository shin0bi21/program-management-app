import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { CycleReference } from '../../../../../../../backend/src/common/referenceData/cycles/contracts/cycleReferenceData.schemas';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import { replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import { setProgram, setProgramCycles } from '../../api/programs.api';
import type { SetProgramInput, Program } from '../../../../../../../backend/src/features/programming/programs/common/contracts/program.schemas';
import ProgramModal from '../../components/ProgramModal/ProgramModal';
import ProgramCyclesModal from '../../components/ProgramCyclesModal/ProgramCyclesModal';
import ManageEnrollmentsModal from '../../components/ManageEnrollmentsModal/ManageEnrollmentsModal';
import type { ProgramCycleAssignment } from '../../../../../../../backend/src/features/programming/programs/common/contracts/programCycle.schemas';
import { setProgramEnrollments } from '../../api/programCycleAssignments.api';
import { PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY } from '../data/useProgramCycleAssignments';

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

  // Cycle rows, enrollments, overview and attendance report shown on this page; other pages reload when opened.
  const refreshProgramCycles = useCallback(() => Promise.all([
    queryClient.invalidateQueries({ queryKey: PROGRAM_CYCLE_ASSIGNMENTS_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: ['programs', 'enrollments'] }),
    queryClient.invalidateQueries({ queryKey: ['programs', 'overview'] }),
    queryClient.invalidateQueries({ queryKey: ['programs', 'cycle-attendance'] }),
  ]), [queryClient]);

  const saveProgram = useCallback(async (data: SetProgramInput, program?: Program) => {
    const saved = await setProgram(data, program?.id);

    if (program) {
      replaceInfiniteListRow(queryClient, programTableQueryKey, saved);
      onProgramSynced(saved);
      void refreshProgramCycles();
    } else {
      void queryClient.invalidateQueries({ queryKey: programTableQueryKey });
    }
  }, [onProgramSynced, programTableQueryKey, queryClient, refreshProgramCycles]);

  const saveProgramCycles = useCallback(async (program: Program, cycleIds: CycleReference['id'][]) => {
    await setProgramCycles(program.id, cycleIds);
    await refreshProgramCycles();
  }, [refreshProgramCycles]);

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
        await setProgramEnrollments(target, { youthIds });
        await refreshProgramCycles();
      },
    });
  }, [openModal, refreshProgramCycles]);

  return {
    addProgram,
    editProgram,
    manageProgramCycles,
    manageEnrollments,
    saveProgram,
    saveProgramCycles,
  };
}
