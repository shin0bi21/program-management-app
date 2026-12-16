import { useController, useForm } from 'react-hook-form';
import { getErrorMessage } from '../../../../../../../../http/errors';
import type { SaveSessionAttachmentInput } from '../../api/sessionAttachments.api';
import useSessionRoster from '../../../../../hooks/data/useSessionRoster';
import { getFormSubmitStatus, type ModalAction } from '../../../../../../../../common/components/Modal/submitStatus';
import type { Session } from '../../../../../../../../common/types/session';
import type { SessionAttachment } from '../../../../../types';

interface SessionAttachmentDraft {
  title: string;
  file?: FileList;
  description: string;
  youthIds: string[];
}

export interface UseSessionAttachmentModalOptions {
  queryKey: readonly unknown[];
  session: Session;
  attachment?: SessionAttachment | null;
  onSave: (data: SaveSessionAttachmentInput) => Promise<void>;
}

/**
 * Owns attachment upload or metadata-edit drafts and submission feedback.
 * Same-ID saved-record refreshes preserve the draft.
 * @param options - Current saved session and attachment, roster query scope, and save callback.
 * @example useSessionAttachmentModal({ queryKey: ['sessions'], session, attachment, onSave })
 */
export default function useSessionAttachmentModal({
  queryKey,
  session,
  attachment,
  onSave,
}: UseSessionAttachmentModalOptions) {
  const { control, register, watch, handleSubmit, setError, formState } = useForm<SessionAttachmentDraft>({
    defaultValues: {
      title: attachment?.title ?? '',
      description: attachment?.description ?? '',
      youthIds: attachment?.youth.map(youth => youth.youthId) ?? [],
    },
  });
  const { field: youthIdsField } = useController({ control, name: 'youthIds' });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const draft = watch();
  const rosterQuery = useSessionRoster(session.id, queryKey);

  /**
   * Saves trimmed metadata and linked youth, adding the chosen file for a new attachment.
   * A new attachment without a nonempty file is blocked before onSave.
   * @example await submit() // onSave({ title: 'Workshop photo', description: null, youthIds: ['youth-1'], file })
   */
  const submit = handleSubmit(async draft => {
    const file = draft.file?.[0];
    if (!attachment && !file?.size) {
      setError('root.submission', { type: 'blocked' });
      return;
    }

    try {
      const description = draft.description.trim();
      const data = { title: draft.title.trim(), description: description || null, youthIds: draft.youthIds };
      await onSave(attachment ? data : { ...data, file: file! });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, `Could not ${attachment ? 'update' : 'add'} attachment`) });
    }
  });

  const action: ModalAction = attachment ? 'update' : 'add';
  return {
    draft,
    register,
    roster: rosterQuery.data ?? [],
    rosterLoading: rosterQuery.isLoading,
    rosterError: rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined,
    submitStatus,
    action,
    statusMessages: {
      submitting: attachment ? 'Saving attachment...' : 'Uploading attachment...',
      error,
    },
    selectYouthIds: youthIdsField.onChange,
    submit,
  };
}
