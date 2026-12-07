import { useForm } from 'react-hook-form';

import { getFormSubmitStatus, type ModalAction } from '../../../../../common/components/Modal/submitStatus';
import type { YouthProfileNoteCategory } from '../../../types';
import { getErrorMessage } from '../../../../../http/errors';
import type { ProfileNoteModalProps } from '../ProfileNoteModal';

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
}: Omit<ProfileNoteModalProps, 'onClose'>) {
  const { register, watch, setValue, handleSubmit, setError, formState } = useForm<ProfileNoteDraft>({ defaultValues: {
    category: note?.category ?? '',
    details: note?.details ?? '',
  } });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();
  const statusMessages = {
    submitting: 'Saving note...',
    error,
  };
  // Draft events.
  const selectCategory = (category: YouthProfileNoteCategory) => {
    setValue('category', category);
  };

  // Submission boundary.
  /** Saves validated note values for this editor. @example await saveNote(draft) */
  async function saveNote(draft: ProfileNoteDraft): Promise<void> {
    const details = draft.details.trim();
    if (!details) {
      setError('root.submission', { message: 'Enter a note.' });
      return;
    }

    if (!draft.category) {
      setError('root.submission', { message: 'Choose a category.' });
      return;
    }

    try {
      await onSave({ category: draft.category, details });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Failed to save profile note') });
    }
  }

  const action: ModalAction = note ? 'update' : 'add';
  return {
    draft,
    submitStatus,
    action,
    statusMessages,
    selectCategory,
    detailsField: register('details'),
    setValue,
    submit: handleSubmit(saveNote),
  };
}
