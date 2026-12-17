import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';

import { setSessionAttachmentSchema, type SetSessionAttachmentInput } from '../../../../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
import { getErrorMessage } from '../../../../../../../../http/errors';
import type { SaveSessionAttachmentInput } from '../../api/sessionAttachments.api';
import useSessionRoster from '../../../../../hooks/data/useSessionRoster';
import type { ModalAction } from '../../../../../../../../common/components/Modal/submitStatus';
import type { Session } from '../../../../../../../../common/types/session';
import type { SessionAttachment } from '../../../../../types';

export interface UseSessionAttachmentModalOptions {
  queryKey: readonly unknown[];
  session: Session;
  attachment?: SessionAttachment | null;
  onSave: (data: SaveSessionAttachmentInput) => Promise<void>;
}

/**
 * Owns attachment upload or metadata-edit drafts and hands the validated attachment to the owner.
 * A new attachment saves with its chosen file; an edit saves metadata and youth links only.
 * @param options - Current saved session and attachment, roster query scope, and save callback.
 * @example useSessionAttachmentModal({ queryKey: ['sessions'], session, attachment, onSave })
 */
export default function useSessionAttachmentModal({
  queryKey,
  session,
  attachment,
  onSave,
}: UseSessionAttachmentModalOptions) {
  const form = useForm<z.input<typeof setSessionAttachmentSchema.body> & { file?: FileList }, unknown, SetSessionAttachmentInput>({
    resolver: zodResolver(setSessionAttachmentSchema.body),
    defaultValues: {
      title: attachment?.title ?? '',
      description: attachment?.description ?? '',
      youthIds: attachment?.youth.map(youth => youth.youthId) ?? [],
    },
  });
  const save = useMutation({
    mutationFn: (input: SaveSessionAttachmentInput) => onSave(input),
  });
  const { field: youthIdsField } = useController({ control: form.control, name: 'youthIds' });
  const rosterQuery = useSessionRoster(session.id, queryKey);

  const action: ModalAction = attachment ? 'update' : 'add';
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
      pending: attachment ? 'Saving attachment...' : 'Uploading attachment...',
      error: `Could not ${attachment ? 'update' : 'add'} attachment`,
    },
    selectYouthIds: youthIdsField.onChange,
    submit: form.handleSubmit(input => {
      const file = form.getValues('file')?.[0];
      save.mutate(file ? { ...input, file } : input);
    }),
  };
}
