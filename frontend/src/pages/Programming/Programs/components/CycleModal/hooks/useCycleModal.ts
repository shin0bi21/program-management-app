import { useForm } from 'react-hook-form';

import { setProgramCycle, type SetCycleResult } from '../../../api/cycles.api';
import type { ProgramCycleAssignment } from '../../../types';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import type { CycleReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { getErrorMessage } from '../../../../../../http/errors';

interface CycleFields {
  title: string;
  startsOn: string;
  endsOn: string;
  selectedProgramIds: string[];
}

interface UseCycleModalOptions {
  cycle: CycleReference | null;
  assignments: ProgramCycleAssignment[];
  programsReady: boolean;
  onSaved: (result: SetCycleResult, operation: 'create' | 'update') => void | Promise<void>;
}

/**
 * Saves one mounted cycle editor with its supplied program assignments.
 * @param options - Saved cycle, loaded assignments, selectable-program readiness, and save callback.
 * @example useCycleModal({ cycle, assignments, programsReady: true, onSaved }).selectedProgramIds
 */
export default function useCycleModal({ cycle, assignments, programsReady, onSaved }: UseCycleModalOptions) {
  const { register, watch, getValues, setValue, handleSubmit, setError, formState } = useForm<CycleFields>({
    defaultValues: {
      title: cycle?.title ?? '',
      startsOn: cycle?.startsOn ?? '',
      endsOn: cycle?.endsOn ?? '',
      selectedProgramIds: assignments.filter(assignment => assignment.cycleId === cycle?.id).map(assignment => assignment.programId),
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const selectedProgramIds = watch('selectedProgramIds');

  const isFormLocked = submitStatus === 'submitting' || submitStatus === 'success';
  const assignmentsReady = programsReady;
  const toggleProgram = (programId: string) => {
    if (isFormLocked || !assignmentsReady) return;
    const ids = getValues('selectedProgramIds');
    setValue('selectedProgramIds', ids.includes(programId) ? ids.filter(id => id !== programId) : [...ids, programId]);
  };

  const submit = handleSubmit(async ({ selectedProgramIds, ...input }) => {
    if (!assignmentsReady) {
      setError('root.submission', { type: 'blocked' });
      return;
    }

    try {
      const command = { ...input, programIds: selectedProgramIds };
      const saved = cycle ? await setProgramCycle(command, cycle.id) : await setProgramCycle(command);
      await onSaved(saved, cycle ? 'update' : 'create');
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save cycle') });
      return;
    }
  });

  return {
    register,
    submitStatus,
    statusMessages: {
      submitting: cycle ? `Updating ${getValues('title')}...` : `Creating ${getValues('title')}...`,
      success: cycle ? 'Cycle updated successfully.' : 'Cycle created successfully.',
      error,
    },
    isFormLocked,
    selectedProgramIds,
    assignmentsReady,
    toggleProgram,
    setValue,
    submit,
  };
}
