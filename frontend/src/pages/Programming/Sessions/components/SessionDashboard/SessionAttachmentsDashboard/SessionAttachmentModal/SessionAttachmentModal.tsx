import FormField from '../../../../../../../common/components/FormField/FormField';
import Modal from '../../../../../../../common/components/Modal/Modal';
import SessionYouthChecklist from '../../../SessionNotes/SessionNoteModal/SessionYouthChecklist';
import useSessionAttachmentModal, { type UseSessionAttachmentModalOptions } from './hooks/useSessionAttachmentModal';
import './SessionAttachmentModal.css';

interface SessionAttachmentModalProps extends UseSessionAttachmentModalOptions {
  onClose: () => void;
}

/**
 * Owns attachment fields and upload selection until close or successful completion.
 * Callers mount this modal only while open (e.g. `{editorTarget && <SessionAttachmentModal key={targetKey} ... />}`).
 * @param props - Saved session/attachment, roster query scope, and save/close callbacks.
 * @example <SessionAttachmentModal queryKey={['sessions']} session={session} onSave={save} onClose={close} />
 */
export default function SessionAttachmentModal(props: SessionAttachmentModalProps) {
  const form = useSessionAttachmentModal(props);

  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title={props.attachment ? 'Edit Attachment' : 'Add Attachment'}
      formId="session-attachment-form"
      save={form.save}
      statusMessages={form.statusMessages}
      action={form.action}
    >
      <form id="session-attachment-form" onSubmit={form.submit}>
        <FormField id="session-attachment-title" label="Title" error={form.errors.title?.message}>
          <input id="session-attachment-title" {...form.register('title')} maxLength={160} required />
        </FormField>
        {!props.attachment && <FormField id="session-attachment-file" label="File" error={form.errors.file?.message}>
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
          className="session-attachment-youth"
          enrollmentRequired={props.session.enrollmentRequired}
          roster={form.roster}
          selectedYouthIds={form.draft.youthIds}
          loading={form.rosterLoading}
          error={form.rosterError}
          onChange={form.selectYouthIds}
        />
      </form>
    </Modal>
  );
}
