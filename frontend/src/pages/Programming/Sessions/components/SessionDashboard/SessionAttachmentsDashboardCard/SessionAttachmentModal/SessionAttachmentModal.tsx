import type { ReactElement } from 'react';
import FormField from '../../../../../../../common/components/FormField/FormField';
import Modal from '../../../../../../../common/components/Modal/Modal';
import ModalFormFooter from '../../../../../../../common/components/Modal/components/ModalFormFooter';
import type { Session } from '../../../../../../../common/features/programming/sessions/types';
import type { SessionAttachment } from '../../../../types';
import type { SaveSessionAttachmentInput } from '../api/sessionAttachments.api';
import SessionYouthChecklist from '../../../SessionNoteModal/SessionYouthChecklist';
import useSessionAttachmentModal from './hooks/useSessionAttachmentModal';
import { getErrorMessage } from '../../../../../../../http/errors';
import './SessionAttachmentModal.css';

interface SessionAttachmentModalProps {
  queryKey: readonly unknown[];
  session: Session | null;
  attachment?: SessionAttachment | null;
  onSave: (data: SaveSessionAttachmentInput) => Promise<void>;
  onClose: () => void;
}

interface AttachmentFormProps extends Omit<SessionAttachmentModalProps, 'session'> {
  session: Session;
}

/**
 * Mounts one attachment draft for the supplied open session and saved attachment.
 * @param props - Saved targets, roster query scope, and save/close callbacks.
 * @example <SessionAttachmentModal queryKey={['sessions']} session={session} onSave={save} onClose={close} />
 */
export default function SessionAttachmentModal({ session, ...props }: SessionAttachmentModalProps): ReactElement | null {
  return session ? <AttachmentForm key={`${session.id}:${props.attachment?.id ?? 'new'}`} session={session} {...props} /> : null;
}

/**
 * Owns attachment fields and upload selection until close or successful completion.
 * @param props - Saved session/attachment and save/close callbacks.
 * @example <AttachmentForm queryKey={['sessions']} session={session} onSave={save} onClose={close} />
 */
function AttachmentForm({ queryKey, session, attachment = null, onSave, onClose }: AttachmentFormProps): ReactElement {
  const workflow = useSessionAttachmentModal({ queryKey, session, attachment, onSave });
  const { roster, rosterQuery, selectedYouthIds, register, submitStatus, statusMessage, submissionComplete, toggleYouth, submit } = workflow;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={attachment ? 'Edit Attachment' : 'Add Attachment'}
      status={submitStatus}
      statusMessage={statusMessage || undefined}
      footer={<ModalFormFooter formId="session-attachment-form" submitStatus={submitStatus} onClose={onClose} />}
    >
      <form id="session-attachment-form" aria-busy={submissionComplete} onSubmit={submit}>
        <FormField id="session-attachment-title" label="Title">
          <input id="session-attachment-title" {...register('title')} maxLength={160} disabled={submissionComplete} required />
        </FormField>
        {!attachment && <FormField id="session-attachment-file" label="File">
          <input
            id="session-attachment-file"
            {...register('file')}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx"
            disabled={submissionComplete}
            required
          />
        </FormField>}
        <FormField id="session-attachment-description" label="Description (optional)">
          <textarea id="session-attachment-description" {...register('description')} rows={4} maxLength={5000} disabled={submissionComplete} />
        </FormField>
        <SessionYouthChecklist
          className="session-attachment-youth"
          enrollmentRequired={session.enrollmentRequired}
          roster={roster}
          selectedYouthIds={selectedYouthIds}
          loading={rosterQuery.isLoading}
          error={rosterQuery.error ? getErrorMessage(rosterQuery.error, 'Could not load session roster') : undefined}
          disabled={submissionComplete}
          onToggle={toggleYouth}
        />
      </form>
    </Modal>
  );
}
