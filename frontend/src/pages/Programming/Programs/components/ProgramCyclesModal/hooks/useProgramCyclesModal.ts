import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';

import { setProgramCycles } from '../../../api/programs.api';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../../http/errors';
import type { ProgramCycleAssignment } from '../../../types';
import { syncProgramCycleAssignmentChanges } from '../../../hooks/actions/programCycleAssignmentCache';

/**
 * Edits assigned cycles for the program draft owned by this keyed modal instance.
 * @param programId - Program whose supplied assignments are edited.
 * @param assignments - Loaded program-cycle rows supplied by the opening page.
 * @param cyclesReady - Whether selectable cycle reference data is available.
 * @example useProgramCyclesModal('program-1', assignments, true) // one program's assigned-cycle draft
 */
export default function useProgramCyclesModal(programId: string, assignments: ProgramCycleAssignment[], cyclesReady: boolean) {
  const queryClient = useQueryClient();
  const { watch, getValues, setValue, handleSubmit, setError, formState } = useForm({
    defaultValues: { selectedCycleIds: assignments.filter(assignment => assignment.programId === programId).map(assignment => assignment.cycleId) },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const selectedCycleIds = watch('selectedCycleIds');

  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';
  const ready = cyclesReady;

  const toggleCycle = (cycleId: string) => {
    if (isFormLocked || !ready) return;
    const ids = getValues('selectedCycleIds');
    setValue('selectedCycleIds', ids.includes(cycleId) ? ids.filter(id => id !== cycleId) : [...ids, cycleId]);
  };

  const submit = handleSubmit(async ({ selectedCycleIds }) => {
    if (!ready) {
      setError('root.submission', { type: 'blocked' });
      return;
    }

    try {
      const saved = await setProgramCycles(programId, selectedCycleIds);
      syncProgramCycleAssignmentChanges(queryClient, saved);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save assigned cycles') });
    }
  });

  return {
    selectedCycleIds,
    isFormLocked,
    ready,
    submitStatus,
    statusMessages: {
      submitting: 'Saving assigned cycles...',
      success: 'Assigned cycles saved.',
      error,
    },
    toggleCycle,
    submit,
  };
}
