import FormField from '../../../../../../../common/components/FormField/FormField';
import Modal, { type ModalContentProps } from '../../../../../../../common/components/Modal/Modal';
import SessionYouthChecklist from '../../../SessionNotes/SessionNoteModal/SessionYouthChecklist';
import useSessionAttachmentModal from './hooks/useSessionAttachmentModal';
import type { Session } from '../../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionAttachment } from '../../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import type { SaveSessionAttachmentInput } from '../api/sessionAttachments.api';

export interface SessionAttachmentModalProps {
  queryKey: readonly unknown[];
  session: Session;
  attachment?: SessionAttachment | null;
  onSave: (input: SaveSessionAttachmentInput) => Promise<void>;
}

/** Supplies the attachment upload or metadata editor. */
export default function SessionAttachmentModal(data: SessionAttachmentModalProps) {
  return <Modal
    data={data}
    title={data.attachment ? 'Edit Attachment' : 'Add Attachment'}
    content={AttachmentForm}
    onSave={input => data.onSave(input)}
    successMessage={() => data.attachment ? 'Updated successfully.' : 'Added successfully.'}
  />;
}

/** Validates the mounted attachment draft and its optional youth links. */
function AttachmentForm(props: ModalContentProps<SessionAttachmentModalProps, SaveSessionAttachmentInput>) {
  const form = useSessionAttachmentModal(props.data);

  return <form id={props.formId} ref={props.formRef} onSubmit={form.handleSubmit(props.onSave)}>
    <FormField id="session-attachment-title" label="Title" error={form.errors.title?.message}>
      <input id="session-attachment-title" {...form.register('title')} maxLength={160} required />
    </FormField>
    {!props.data.attachment && <FormField id="session-attachment-file" label="File" error={form.errors.file?.message}>
      <input
        id="session-attachment-file"
        {...form.register('file')}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx"
        required
      />
    </FormField>}
    <FormField id="session-attachment-description" label="Description (optional)" error={form.errors.description?.message}>
      <textarea id="session-attachment-description" {...form.register('description')} rows={4} maxLength={5000} />
    </FormField>
    <SessionYouthChecklist
      enrollmentRequired={props.data.session.enrollmentRequired}
      roster={form.roster}
      savedYouth={props.data.attachment?.youth}
      selectedYouthIds={form.draft.youthIds}
      loading={form.rosterLoading}
      error={form.rosterError}
      onChange={form.selectYouthIds}
    />
  </form>;
}
