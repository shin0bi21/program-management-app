import { useForm } from 'react-hook-form';

import { getFormSubmitStatus, type ModalAction } from '../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../http/errors';
import type { LeadNote } from '../../../types';

type LeadNoteDraft = Pick<LeadNote, 'details'>;

export interface UseLeadNoteModalOptions {
  note?: LeadNote;
  onSave: (details: LeadNote['details']) => Promise<void>;
}

/**
 * Initializes one follow-up note draft and delegates validated saves to its opening owner.
 * @param options - Optional saved note to edit and the owner save callback.
 * @example useLeadNoteModal({ note, onSave }) // starts with the saved note's details
 */
export default function useLeadNoteModal({
  note,
  onSave,
}: UseLeadNoteModalOptions) {
  const { register, handleSubmit, setError, formState } = useForm<LeadNoteDraft>({
    defaultValues: { details: note?.details ?? '' },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

  /**
   * Saves the trimmed follow-up note through the opening owner.
   * @example await submit() // saves 'Called back; left voicemail'
   */
  const submit = handleSubmit(async ({ details }) => {
    const trimmedDetails = details.trim();
    if (!trimmedDetails) {
      setError('root.submission', { message: 'Enter a follow-up note.' });
      return;
    }
    if (trimmedDetails.length > 500) {
      setError('root.submission', { message: 'Follow-up note must be 500 characters or fewer.' });
      return;
    }

    try {
      await onSave(trimmedDetails);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save the follow-up note') });
    }
  });

  const action: ModalAction = note ? 'update' : 'add';
  return {
    register,
    submitStatus,
    action,
    statusMessages: {
      submitting: note ? 'Saving follow-up note...' : 'Adding follow-up note...',
      error,
    },
    submit,
  };
}
