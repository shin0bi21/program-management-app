import { useController, useForm } from 'react-hook-form';

import { getFormSubmitStatus, type ModalAction } from '../../../../../../../common/components/Modal/submitStatus';
import type { Session } from '../../../../../../../common/types/session';
import { getErrorMessage } from '../../../../../../../http/errors';
import type { SetSessionNoteInput } from '../../../../api/sessions.api';
import useSessionRoster from '../../../../hooks/data/useSessionRoster';
import type {
  SessionNote,
  SessionNoteCategory,
} from '../../../../types';

interface SessionNoteDraft {
  category: SessionNoteCategory | '';
  details: string;
  youthIds: string[];
}

export interface UseSessionNoteModalOptions {
  session: Pick<Session, 'id' | 'enrollmentRequired'>;
  note?: SessionNote | null;
  youthId?: string;
  hideYouthSelection?: boolean;
  onSave: (data: SetSessionNoteInput) => Promise<void>;
}

/**
 * Owns one mounted note draft from supplied values and loads optional youth choices.
 * @param options - Saved session/note, optional youth context, and save callback.
 * @example useSessionNoteModal({ session, note, onSave }) // edits the supplied note
 */
export default function useSessionNoteModal({
  session,
  note = null,
  youthId,
  hideYouthSelection = false,
  onSave,
}: UseSessionNoteModalOptions) {
  const { control, register, watch, handleSubmit, setError, formState } = useForm<SessionNoteDraft>({
    defaultValues: {
      category: note?.category ?? '',
      details: note?.details ?? '',
      youthIds: note?.youth.map(youth => youth.youthId) ?? (youthId ? [youthId] : []),
    },
  });
  const { field: categoryField } = useController({ control, name: 'category' });
  const { field: youthIdsField } = useController({ control, name: 'youthIds' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  // Youth links are optional, so roster loading does not block note submission.
  const rosterQuery = useSessionRoster(hideYouthSelection ? undefined : session.id);

  /**
   * Saves the trimmed note with its category and linked youth through the opening owner.
   * @example await submit() // saves { category, details, youthIds: ['youth-1'] }
   */
  const submit = handleSubmit(async ({ category, details, youthIds }) => {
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
      await onSave({ category, details: trimmedDetails, youthIds });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, `Could not ${note ? 'update' : 'add'} session note`) });
    }
  });

  const action: ModalAction = note ? 'update' : 'add';
  return {
    draft,
    register,
    roster: rosterQuery.data ?? [],
    rosterLoading: rosterQuery.isLoading,
    rosterError: rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined,
    submitStatus,
    action,
    statusMessages: {
      submitting: note ? 'Saving session note...' : 'Adding session note...',
      error,
    },
    selectCategory: categoryField.onChange,
    selectYouthIds: youthIdsField.onChange,
    submit,
  };
}
