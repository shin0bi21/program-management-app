import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';

import { setSessionAttachmentSchema, type SessionAttachment, type SetSessionAttachmentInput } from '../../../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import type { Session } from '../../../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { getErrorMessage } from '../../../../../../../../http/errors';
import type { SaveSessionAttachmentInput } from '../../api/sessionAttachments.api';
import useSessionRoster from '../../../../../hooks/data/useSessionRoster';

export interface UseSessionAttachmentModalOptions {
  queryKey: readonly unknown[];
  session: Session;
  attachment?: SessionAttachment | null;
}

/** Initializes attachment fields and loads optional roster choices. */
export default function useSessionAttachmentModal({ queryKey, session, attachment }: UseSessionAttachmentModalOptions) {
  const form = useForm<z.input<typeof setSessionAttachmentSchema.body> & { file?: FileList }, unknown, SetSessionAttachmentInput>({
    resolver: zodResolver(setSessionAttachmentSchema.body),
    defaultValues: {
      title: attachment?.title ?? '',
      description: attachment?.description ?? '',
      youthIds: attachment?.youth.map(youth => youth.youthId) ?? [],
    },
  });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });
  const rosterQuery = useSessionRoster(session.id, queryKey);

  return {
    draft: form.watch(),
    register: form.register,
    errors: form.formState.errors,
    roster: rosterQuery.data ?? [],
    rosterLoading: rosterQuery.isLoading,
    rosterError: rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined,
    selectYouthIds: youthIdsField.onChange,
    handleSubmit: (onSubmit: (input: SaveSessionAttachmentInput) => void) => form.handleSubmit(input => {
      const file = form.getValues('file')?.[0];
      onSubmit(file ? { ...input, file } : input);
    }),
  };
}
