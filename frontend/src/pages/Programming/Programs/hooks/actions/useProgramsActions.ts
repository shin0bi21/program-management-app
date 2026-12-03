import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { ConfirmAction } from '../../../../../common/components/ConfirmModal/types';
import type { CycleReference } from '../../../../../common/features/referenceData/api/referenceData.api';
import { referenceDataKeys } from '../../../../../common/features/referenceData/hooks/useReferenceData';
import { removeInfiniteListRow, replaceInfiniteListRow } from '../../../../../query/infiniteListCache';
import { deleteProgramCycle, setProgramCycle } from '../../api/cycles.api';
import { setProgram, setProgramCycles } from '../../api/programs.api';
import { CYCLE_TABLE_QUERY_KEY } from '../../components/CycleTable/queryKeys';
import type { CycleModalTarget, Program, ProgramModalTarget } from '../../types';
import { syncProgramCycleAssignmentChanges } from './programCycleAssignmentCache';

interface UseProgramsActionsOptions {
  programTableQueryKey: readonly unknown[];
  onProgramSynced: (program: Program) => void;
}

/**
 * Owns program/cycle modal targets, saves, deletions, and cache reconciliation across Programs queries.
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
  const [cycleTarget, setCycleTarget] = useState<CycleModalTarget | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const addProgram = useCallback(() => setProgramTarget({ mode: 'add' }), []);
  const editProgram = useCallback((program: Program) => setProgramTarget({ mode: 'edit', program }), []);
  const closeProgramModal = useCallback(() => setProgramTarget(null), []);
  const manageProgramCycles = useCallback((program: Program) => setAssignmentsTarget(program), []);
  const closeAssignmentsModal = useCallback(() => setAssignmentsTarget(null), []);
  const addCycle = useCallback(() => setCycleTarget({ mode: 'add' }), []);
  const editCycle = useCallback((cycle: CycleReference) => setCycleTarget({ mode: 'edit', cycle }), []);
  const closeCycleModal = useCallback(() => setCycleTarget(null), []);
  const closeConfirmation = useCallback(() => setConfirmAction(null), []);

  const saveProgram = useCallback(async (data: Partial<Program>) => {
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
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs(false) });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.programs(true) });
    void queryClient.invalidateQueries({ queryKey: referenceDataKeys.sessionScheduling });
  }, [onProgramSynced, programTableQueryKey, programTarget, queryClient]);

  const saveProgramCycles = useCallback(async (cycleIds: CycleReference['id'][]) => {
    if (!assignmentsTarget) return;

    const saved = await setProgramCycles(assignmentsTarget.id, cycleIds);
    syncProgramCycleAssignmentChanges(queryClient, saved);
  }, [assignmentsTarget, queryClient]);

  const saveCycle = useCallback(async (data: Partial<CycleReference> & { programIds: Program['id'][] }) => {
    const isEdit = cycleTarget?.mode === 'edit';
    const result = isEdit
      ? await setProgramCycle(data, cycleTarget.cycle.id)
      : await setProgramCycle(data);

    if (isEdit) {
      replaceInfiniteListRow(queryClient, CYCLE_TABLE_QUERY_KEY, result.cycle);
    } else {
      void queryClient.invalidateQueries({ queryKey: CYCLE_TABLE_QUERY_KEY });
    }

    syncProgramCycleAssignmentChanges(queryClient, result);
    const choices = queryClient.getQueryData<CycleReference[]>(referenceDataKeys.cycles);
    if (choices) {
      queryClient.setQueryData(
        referenceDataKeys.cycles,
        choices.some(cycle => cycle.id === result.cycle.id)
          ? choices.map(cycle => cycle.id === result.cycle.id ? result.cycle : cycle)
          : [...choices, result.cycle],
      );
    } else {
      void queryClient.invalidateQueries({ queryKey: referenceDataKeys.cycles });
    }
  }, [cycleTarget, queryClient]);

  const deleteCycle = useCallback((cycle: CycleReference) => {
    setConfirmAction({
      title: 'Delete Cycle',
      message: `Delete ${cycle.title}? Cycles assigned to programs or logged hours cannot be deleted.`,
      confirmVariant: 'danger',
      successMessage: 'Cycle deleted',
      onConfirm: async () => {
        await deleteProgramCycle(cycle.id);

        removeInfiniteListRow(queryClient, CYCLE_TABLE_QUERY_KEY, cycle.id);
        queryClient.setQueryData<CycleReference[]>(referenceDataKeys.cycles, current => (
          (current ?? []).filter(choice => choice.id !== cycle.id)
        ));
      },
    });
  }, [queryClient]);

  return {
    addProgram,
    editProgram,
    manageProgramCycles,
    addCycle,
    editCycle,
    deleteCycle,
    programModal: { target: programTarget, close: closeProgramModal, save: saveProgram },
    assignmentsModal: { target: assignmentsTarget, close: closeAssignmentsModal, save: saveProgramCycles },
    cycleModal: { target: cycleTarget, close: closeCycleModal, save: saveCycle },
    confirmation: { action: confirmAction, close: closeConfirmation },
  };
}
