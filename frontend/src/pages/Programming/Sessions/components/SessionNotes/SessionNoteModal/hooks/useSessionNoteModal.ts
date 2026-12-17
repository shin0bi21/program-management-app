import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';

import type { ModalAction } from '../../../../../../../common/components/Modal/submitStatus';
import type { Session } from '../../../../../../../common/types/session';
import { getErrorMessage } from '../../../../../../../http/errors';
import useSessionRoster from '../../../../hooks/data/useSessionRoster';
import type { SessionNote } from '../../../../types';
import { setSessionNoteSchema, type SetSessionNoteInput } from '../../../../../../../../../backend/src/contracts/programming/sessions/session.schemas';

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
  const form = useForm({
    resolver: zodResolver(setSessionNoteSchema.body),
    defaultValues: {
      category: note?.category,
      details: note?.details ?? '',
      youthIds: note?.youth.map(youth => youth.youthId) ?? (youthId ? [youthId] : []),
    },
  });
  const save = useMutation({ mutationFn: (input: SetSessionNoteInput) => onSave(input) });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });

  // Youth links are optional, so roster loading does not block note submission.
  const rosterQuery = useSessionRoster(hideYouthSelection ? undefined : session.id);

  const action: ModalAction = note ? 'update' : 'add';
  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    roster: rosterQuery.data ?? [],
    rosterLoading: rosterQuery.isLoading,
    rosterError: rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined,
    save,
    action,
    statusMessages: {
      pending: note ? 'Saving session note...' : 'Adding session note...',
      error: `Could not ${note ? 'update' : 'add'} session note`,
    },
    selectCategory: categoryField.onChange,
    selectYouthIds: youthIdsField.onChange,
    submit: form.handleSubmit(input => save.mutate(input)),
  };
}
