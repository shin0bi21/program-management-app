import { useForm } from 'react-hook-form';

import { setYouthProfileNote } from '../../../api/youth.api';
import { getFormSubmitStatus, type ModalAction } from '../../../../../common/components/Modal/submitStatus';
import type { YouthProfileNote, YouthProfileNoteCategory } from '../../../types';
import { getErrorMessage } from '../../../../../http/errors';

interface ProfileNoteDraft {
  category: YouthProfileNoteCategory | '';
  details: string;
}

interface UseProfileNoteModalOptions {
  youthId: string;
  note?: YouthProfileNote;
  onSaved: (note: YouthProfileNote) => void;
}

/**
 * Owns one mounted profile-note draft and saves its supplied youth/note target.
 * @param options - Youth ID, optional saved note, and authoritative save callback.
 * @example useProfileNoteModal({ youthId, note, onSaved }) // edits supplied note values
 */
export default function useProfileNoteModal({
  youthId,
  note,
  onSaved,
}: UseProfileNoteModalOptions) {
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

    const input = {
      category: draft.category,
      details,
    };

    let saved: YouthProfileNote;
    try {
      saved = note
        ? await setYouthProfileNote(youthId, input, note.id)
        : await setYouthProfileNote(youthId, input);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, 'Failed to save profile note') });
      return;
    }

    onSaved(saved);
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
