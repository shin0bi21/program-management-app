import type { ReactElement } from 'react';
import FormField from '../../../../../../../common/components/FormField/FormField';
import Modal from '../../../../../../../common/components/Modal/Modal';
import type { Session } from '../../../../../../../common/types/session';
import type { SessionAttachment } from '../../../../types';
import type { SaveSessionAttachmentInput } from '../api/sessionAttachments.api';
import SessionYouthChecklist from '../../../SessionNotes/SessionNoteModal/SessionYouthChecklist';
import useSessionAttachmentModal from './hooks/useSessionAttachmentModal';
import { getErrorMessage } from '../../../../../../../http/errors';
import './SessionAttachmentModal.css';

interface SessionAttachmentModalProps {
  queryKey: readonly unknown[];
  session: Session;
  attachment?: SessionAttachment | null;
  onSave: (data: SaveSessionAttachmentInput) => Promise<void>;
  onClose: () => void;
}

/**
 * Owns attachment fields and upload selection until close or successful completion.
 * Callers mount this modal only while open (e.g. `{editorTarget && <SessionAttachmentModal key={targetKey} ... />}`).
 * @param props - Saved session/attachment, roster query scope, and save/close callbacks.
 * @example <SessionAttachmentModal queryKey={['sessions']} session={session} onSave={save} onClose={close} />
 */
export default function SessionAttachmentModal({
  queryKey,
  session,
  attachment = null,
  onSave,
  onClose,
}: SessionAttachmentModalProps): ReactElement {
  const workflow = useSessionAttachmentModal({ queryKey, session, attachment, onSave });
  const { roster, rosterQuery, selectedYouthIds, register, submitStatus, action, statusMessages, isFormLocked, toggleYouth, submit } = workflow;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={attachment ? 'Edit Attachment' : 'Add Attachment'}
      formId="session-attachment-form"
      status={submitStatus}
      statusMessages={statusMessages}
      action={action}
    >
      <form id="session-attachment-form" aria-busy={isFormLocked} onSubmit={submit}>
        <FormField id="session-attachment-title" label="Title">
          <input id="session-attachment-title" {...register('title')} maxLength={160} disabled={isFormLocked} required />
        </FormField>
        {!attachment && <FormField id="session-attachment-file" label="File">
          <input
            id="session-attachment-file"
            {...register('file')}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx"
            disabled={isFormLocked}
            required
          />
        </FormField>}
        <FormField id="session-attachment-description" label="Description (optional)">
          <textarea id="session-attachment-description" {...register('description')} rows={4} maxLength={5000} disabled={isFormLocked} />
        </FormField>
        <SessionYouthChecklist
          className="session-attachment-youth"
          enrollmentRequired={session.enrollmentRequired}
          roster={roster}
          selectedYouthIds={selectedYouthIds}
          loading={rosterQuery.isLoading}
          error={rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined}
          disabled={isFormLocked}
          onToggle={toggleYouth}
        />
      </form>
    </Modal>
  );
}
