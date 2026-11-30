import { useForm } from 'react-hook-form';

import { getFormSubmitStatus } from '../../../../../common/components/Modal/submitStatus';
import { getErrorMessage } from '../../../../../http/errors';

import { createLeadNote, updateLeadNote } from '../../../api/leads.api';
import type { Lead, LeadNote } from '../../../types';

interface LeadNoteDraft {
  details: string;
}

interface UseLeadNoteModalOptions {
  lead: Pick<Lead, 'id'>;
  note?: LeadNote;
  onSaved: (note: LeadNote) => void;
}

/**
 * Initializes and saves one follow-up note draft for the mounted editor.
 * @param options - Lead to add a note to, or its saved note to edit, and the save callback.
 * @example useLeadNoteModal({ lead, note, onSaved }) // starts with the saved note's details
 */
export default function useLeadNoteModal({
  lead,
  note,
  onSaved,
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

    let result: LeadNote;
    try {
      result = note
        ? await updateLeadNote(lead.id, note.id, normalizedDetails)
        : await createLeadNote(lead.id, normalizedDetails);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Could not save the follow-up note') });
      return;
    }

    onSaved(result);
  }

  const statusMessages = {
    submitting: note ? 'Saving follow-up note...' : 'Adding follow-up note...',
    success: note ? 'Follow-up note saved.' : 'Follow-up note added.',
    error,
  };

  return {
    detailsField: register('details'),
    setValue,
    submitStatus,
    statusMessages,
    submit: handleSubmit(saveNote),
  };
}
