import type { BaseSyntheticEvent } from 'react';
import { useForm, type UseFormRegister, type UseFormSetValue } from 'react-hook-form';
import type { UseQueryResult } from '@tanstack/react-query';
import { getErrorMessage } from '../../../../../../../../http/errors';
import type { SaveSessionAttachmentInput } from '../../api/sessionAttachments.api';
import useSessionRoster from '../../../../../hooks/data/useSessionRoster';
import { getFormSubmitStatus, type SubmitStatus, type SubmitStatusMessages } from '../../../../../../../../common/components/Modal/submitStatus';
import type { Session } from '../../../../../../../../common/features/programming/sessions/types';
import type { SessionAttachment, SessionRosterMember } from '../../../../../types';

interface SessionAttachmentDraft {
  title: string;
  file?: FileList;
  description: string;
  selectedYouthIds: string[];
}

interface SessionAttachmentModalOptions {
  queryKey: readonly unknown[];
  session: Session;
  attachment: SessionAttachment | null;
  onSave: (data: SaveSessionAttachmentInput) => Promise<void>;
}

interface SessionAttachmentModalWorkflow {
  roster: SessionRosterMember[];
  rosterQuery: UseQueryResult<SessionRosterMember[]>;
  selectedYouthIds: string[];
  register: UseFormRegister<SessionAttachmentDraft>;
  setValue: UseFormSetValue<SessionAttachmentDraft>;
  submitStatus: SubmitStatus;
  statusMessages: SubmitStatusMessages;
  isFormLocked: boolean;
  toggleYouth: (youthId: string) => void;
  submit: (event?: BaseSyntheticEvent) => Promise<void>;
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
}: SessionAttachmentModalOptions): SessionAttachmentModalWorkflow {
  const { register, watch, getValues, setValue, handleSubmit, setError, formState } = useForm<SessionAttachmentDraft>({
    defaultValues: {
      title: attachment?.title ?? '',
      description: attachment?.description ?? '',
      selectedYouthIds: attachment?.youth.map(youth => youth.youthId) ?? [],
    },
  });
  const error = formState.errors.root?.submission?.message;
  const submitStatus = getFormSubmitStatus(formState.isSubmitting, formState.isSubmitSuccessful, error);
  const selectedYouthIds = watch('selectedYouthIds');
  const rosterQuery = useSessionRoster(session.id, queryKey);

  const toggleYouth = (youthId: string) => {
    const ids = getValues('selectedYouthIds');
    setValue('selectedYouthIds', ids.includes(youthId) ? ids.filter(id => id !== youthId) : [...ids, youthId]);
  };

  const submit = handleSubmit(async draft => {
    const file = draft.file?.[0];
    if (!attachment && !file?.size) {
      setError('root.submission', { type: 'blocked' });
      return;
    }

    try {
      const description = draft.description.trim();
      const data = { title: draft.title.trim(), description: description || null, youthIds: draft.selectedYouthIds };
      await onSave(attachment ? data : { ...data, file: file! });
    } catch (cause) {
      setError('root.submission', { message: getErrorMessage(cause, `Could not ${attachment ? 'update' : 'add'} attachment`) });
    }
  });

  return {
    roster: rosterQuery.data ?? [], rosterQuery, selectedYouthIds, register, setValue,
    submitStatus,
    statusMessages: {
      submitting: attachment ? 'Saving attachment...' : 'Uploading attachment...',
      success: attachment ? 'Attachment successfully updated.' : 'Attachment successfully added.',
      error,
    },
    isFormLocked: submitStatus === 'submitting' || submitStatus === 'success',
    toggleYouth, submit,
  };
}
