import { useController, useForm } from 'react-hook-form';

import { getFormSubmitStatus } from '../../../../../../common/components/Modal/submitStatus';
import type { CycleReference } from '../../../../../../common/features/referenceData/api/referenceData.api';
import { getErrorMessage } from '../../../../../../http/errors';
import type { Program, ProgramCycleAssignment } from '../../../types';

export interface UseProgramCyclesModalOptions {
  program: Pick<Program, 'id'>;
  assignments: ProgramCycleAssignment[];
  onSave: (cycleIds: CycleReference['id'][]) => Promise<void>;
}

/**
 * Edits assigned cycles for one mounted program draft and delegates persistence to the owner.
 * @param options - Program, loaded assignments, and save callback.
 * @example useProgramCyclesModal({ program, assignments, onSave }) // draft.cycleIds starts with the program's cycles
 */
export default function useProgramCyclesModal({ program, assignments, onSave }: UseProgramCyclesModalOptions) {
  const { control, watch, handleSubmit, setError, formState } = useForm({
    defaultValues: {
      cycleIds: assignments
        .filter(assignment => assignment.programId === program.id)
        .map(assignment => assignment.cycleId),
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const { field: cycleIdsField } = useController({ control, name: 'cycleIds' });
  const draft = watch();

  /**
   * Saves the replacement cycle IDs.
   * @example await submit() // onSave(['cycle-2'])
   */
  const submit = handleSubmit(async ({ cycleIds }) => {
    try {
      await onSave(cycleIds);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save assigned cycles') });
    }
  });

  return {
    draft,
    submitStatus,
    statusMessages: {
      submitting: 'Saving assigned cycles...',
      success: 'Assigned cycles saved.',
      error,
    },
    selectCycleIds: cycleIdsField.onChange,
    submit,
  };
}
