import { useForm } from 'react-hook-form';

import { getFormSubmitStatus, type ModalAction } from '../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../http/errors';
import type { LeadNote } from '../../../types';

type LeadNoteDraft = Pick<LeadNote, 'details'>;

interface UseLeadNoteModalOptions {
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
  const { register, setValue, handleSubmit, setError, formState } = useForm<LeadNoteDraft>({
    defaultValues: { details: note?.details ?? '' },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);

  /** Saves validated note values for this editor. @example await saveNote(draft) */
  async function saveNote({ details }: LeadNoteDraft): Promise<void> {
    const normalizedDetails = details.trim();
    if (!normalizedDetails) {
      setError('root.submission', { message: 'Enter a follow-up note.' });
      return;
    }
    if (normalizedDetails.length > 500) {
      setError('root.submission', { message: 'Follow-up note must be 500 characters or fewer.' });
      return;
    }

    try {
      await onSave(normalizedDetails);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save the follow-up note') });
    }
  }

  const statusMessages = {
    submitting: note ? 'Saving follow-up note...' : 'Adding follow-up note...',
    error,
  };

  const action: ModalAction = note ? 'update' : 'add';
  return {
    detailsField: register('details'),
    setValue,
    submitStatus,
    action,
    statusMessages,
    submit: handleSubmit(saveNote),
  };
}
