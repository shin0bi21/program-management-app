import { useForm } from 'react-hook-form';

import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import type { CycleReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { getErrorMessage } from '../../../../../../http/errors';
import type { Program, ProgramCycleAssignment } from '../../../types';

interface UseProgramCyclesModalOptions {
  programId: Program['id'];
  assignments: ProgramCycleAssignment[];
  cyclesReady: boolean;
  onSave: (cycleIds: CycleReference['id'][]) => Promise<void>;
}

/**
 * Edits assigned cycles for one mounted program draft and delegates persistence to the owner.
 * @param options - Program ID, loaded assignments, cycle readiness, and save callback.
 * @example useProgramCyclesModal({ programId: 'program-1', assignments, cyclesReady: true, onSave })
 */
export default function useProgramCyclesModal({
  programId,
  assignments,
  cyclesReady,
  onSave,
}: UseProgramCyclesModalOptions) {
  const { watch, getValues, setValue, handleSubmit, setError, formState } = useForm({
    defaultValues: {
      selectedCycleIds: assignments
        .filter(assignment => assignment.programId === programId)
        .map(assignment => assignment.cycleId),
    },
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
      await onSave(selectedCycleIds);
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
