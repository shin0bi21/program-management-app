import type { BaseSyntheticEvent } from 'react';
import { useForm, type UseFormRegisterReturn, type UseFormSetValue } from 'react-hook-form';

import type { SessionNoteInput } from '../../../api/sessions.api';
import useSessionRoster from '../../../hooks/data/useSessionRoster';
import { getFormSubmitStatus, type SubmitStatus, type SubmitStatusMessages } from '../../../../../../common/components/Modal/submitStatus';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import type {
  SessionNote,
  SessionNoteCategory,
  SessionRosterMember,
} from '../../../types';
import { getErrorMessage } from '../../../../../../http/errors';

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
  onSave: (data: SessionNoteInput) => Promise<void>;
}

interface SessionNoteModalWorkflow {
  draft: SessionNoteDraft;
  roster: SessionRosterMember[];
  rosterLoading: boolean;
  rosterError: string | undefined;
  submitStatus: SubmitStatus;
  statusMessages: SubmitStatusMessages;
  isFormLocked: boolean;
  updateCategory: (category: SessionNoteCategory) => void;
  detailsField: UseFormRegisterReturn<'details'>;
  setValue: UseFormSetValue<SessionNoteDraft>;
  toggleYouth: (youthId: string) => void;
  submit: (event?: BaseSyntheticEvent) => Promise<void>;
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
}: UseSessionNoteModalOptions): SessionNoteModalWorkflow {
  const { register, watch, getValues, setValue, handleSubmit, setError, formState } = useForm<SessionNoteDraft>({ defaultValues: {
    category: note?.category ?? '',
    details: note?.details ?? '',
    youthIds: note?.youth.map(youth => youth.youthId) ?? (youthId ? [youthId] : []),
  } });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();

  // Youth links are optional, so roster loading does not block note submission.
  const rosterQuery = useSessionRoster(hideYouthSelection ? undefined : session.id);

  const updateCategory = (category: SessionNoteCategory) => {
    setValue('category', category);
  };
  const toggleYouth = (youthId: string) => {
    const youthIds = getValues('youthIds');
    setValue('youthIds', youthIds.includes(youthId)
      ? youthIds.filter(id => id !== youthId)
      : [...youthIds, youthId]);
  };

  /** Saves validated note values for this editor. @example await saveNote(draft) */
  async function saveNote(draft: SessionNoteDraft): Promise<void> {
    const details = draft.details.trim();
    if (!details) {
      setError('root.submission', { message: 'Enter a note.' });
      return;
    }

    if (!draft.category) {
      setError('root.submission', { message: 'Choose a category.' });
      return;
    }

    const data = {
      category: draft.category,
      details,
      youthIds: draft.youthIds,
    };

    try {
      await onSave(data);
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, `Could not ${note ? 'update' : 'add'} session note`) });
    }
  }

  return {
    draft,
    roster: rosterQuery.data ?? [],
    rosterLoading: rosterQuery.isLoading,
    rosterError: rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined,
    submitStatus,
    statusMessages: {
      submitting: note ? 'Saving session note...' : 'Adding session note...',
      success: note ? 'Session note successfully updated.' : 'Session note successfully added.',
      error,
    },
    isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
    updateCategory,
    detailsField: register('details'),
    setValue,
    toggleYouth,
    submit: handleSubmit(saveNote),
  };
}
