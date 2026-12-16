import { useController, useForm } from 'react-hook-form';

import { getFormSubmitStatus, type ModalAction } from '../../../../../common/components/Modal/submitStatus';
import type { YouthProfileNote, YouthProfileNoteCategory } from '../../../types';
import { getErrorMessage } from '../../../../../http/errors';
import type { SetYouthProfileNoteInput } from '../../../api/youth.api';

export interface UseProfileNoteModalOptions {
  note?: YouthProfileNote;
  /** Persists the note for the editor's youth and reconciles the page; rejects when the save fails. */
  onSave: (input: SetYouthProfileNoteInput) => Promise<void>;
}

interface ProfileNoteDraft {
  category: YouthProfileNoteCategory | '';
  details: string;
}

/**
 * Owns one mounted profile-note draft and submits it through the opening owner.
 * @param options - Optional saved note and save action.
 * @example useProfileNoteModal({ note, onSave }) // edits supplied note values
 */
export default function useProfileNoteModal({
  note,
  onSave,
}: UseProfileNoteModalOptions) {
  const { control, register, watch, handleSubmit, setError, formState } = useForm<ProfileNoteDraft>({ defaultValues: {
    category: note?.category ?? '',
    details: note?.details ?? '',
  } });
  const { field: categoryField } = useController({ control, name: 'category' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  /**
   * Saves the trimmed note with its category through the opening owner.
   * @example await submit() // saves { category: 'general', details: 'Met with family' }
   */
  const submit = handleSubmit(async ({ category, details }) => {
    const trimmedDetails = details.trim();
    if (!trimmedDetails) {
      setError('root.submission', { message: 'Enter a note.' });
      return;
    }

    if (!category) {
      setError('root.submission', { message: 'Choose a category.' });
      return;
    }

    try {
      await onSave({ category, details: trimmedDetails });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Failed to save profile note') });
    }
  });

  const action: ModalAction = note ? 'update' : 'add';
  return {
    draft,
    register,
    submitStatus,
    action,
    statusMessages: {
      submitting: 'Saving note...',
      error,
    },
    selectCategory: categoryField.onChange,
    submit,
  };
}
