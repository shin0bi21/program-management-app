import { useQuery } from '@tanstack/react-query';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { referenceDataKeys } from '../../../../../../../common/features/referenceData/hooks/useReferenceData';
import { getErrorMessage } from '../../../../../../../http/errors';
import { getSessionNoteReferenceData } from '../../../../api/sessions.api';
import useSessionRoster from '../../../../hooks/data/useSessionRoster';
import type { Session } from '../../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { setSessionNoteSchema, type SessionNote } from '../../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';

export interface UseSessionNoteModalOptions {
  session: Pick<Session, 'id' | 'enrollmentRequired'>;
  note?: SessionNote | null;
  youthId?: string;
  hideYouthSelection?: boolean;
}

/** Initializes the note and loads optional youth choices for this opening. */
export default function useSessionNoteModal({
  session,
  note = null,
  youthId,
  hideYouthSelection = false,
}: UseSessionNoteModalOptions) {
  const form = useForm({
    resolver: zodResolver(setSessionNoteSchema.body),
    defaultValues: {
      category: note?.category,
      details: note?.details ?? '',
      youthIds: note?.youth.map(youth => youth.youthId) ?? (youthId ? [youthId] : []),
    },
  });
  const { field: categoryField } = useController({ control: form.control, name: 'category' });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });

  // Youth links are optional, so roster loading does not block note submission.
  const rosterQuery = useSessionRoster(hideYouthSelection ? undefined : session.id);
  const categoriesQuery = useQuery({
    queryKey: referenceDataKeys.sessionNoteCategories,
    queryFn: ({ signal }) => getSessionNoteReferenceData({ signal }),
  });

  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    categoryOptions: categoriesQuery.data?.categories ?? [],
    roster: rosterQuery.data ?? [],
    rosterLoading: rosterQuery.isLoading,
    rosterError: rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined,
    selectCategory: categoryField.onChange,
    selectYouthIds: youthIdsField.onChange,
    handleSubmit: form.handleSubmit,
  };
}
