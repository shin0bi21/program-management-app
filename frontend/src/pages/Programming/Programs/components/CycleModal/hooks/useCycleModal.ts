import { useForm } from 'react-hook-form';

import type { CycleModalTarget, Program, ProgramCycleAssignment } from '../../../types';
import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import type { CycleReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { getErrorMessage } from '../../../../../../http/errors';

interface CycleFields {
  title: string;
  startsOn: string;
  endsOn: string;
  selectedProgramIds: string[];
}

export interface UseCycleModalOptions {
  target: CycleModalTarget;
  assignments: ProgramCycleAssignment[];
  programsReady: boolean;
  onSave: (data: Partial<CycleReference> & { programIds: Program['id'][] }) => Promise<void>;
}

/**
 * Owns one mounted cycle editor and delegates validated saves to the page owner.
 * @param options - Active add/edit target, loaded assignments, program readiness, and save callback.
 * @example useCycleModal({ target: { mode: 'add' }, assignments, programsReady: true, onSave })
 */
export default function useCycleModal({ target, assignments, programsReady, onSave }: UseCycleModalOptions) {
  const cycle = target.mode === 'edit' ? target.cycle : null;
  const { register, watch, getValues, setValue, handleSubmit, setError, formState } = useForm<CycleFields>({
    defaultValues: {
      title: cycle?.title ?? '',
      startsOn: cycle?.startsOn ?? '',
      endsOn: cycle?.endsOn ?? '',
      selectedProgramIds: assignments
        .filter(assignment => assignment.cycleId === cycle?.id)
        .map(assignment => assignment.programId),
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
      await onSave({ ...input, programIds: selectedProgramIds });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save cycle') });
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
