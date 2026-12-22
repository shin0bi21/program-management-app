import type { ReactNode } from 'react';
import Button from '../../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionAttachment } from '../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import SessionAttachmentModal from './SessionAttachmentModal/SessionAttachmentModal';
import SessionAttachmentRow from './SessionAttachmentRow/SessionAttachmentRow';
import SessionAttachmentViewerModal from './SessionAttachmentViewerModal/SessionAttachmentViewerModal';
import MessageOverlay from '../../../../../../common/components/MessageOverlay/MessageOverlay';
import {
  createSessionAttachment,
  deleteSessionAttachment,
  getSessionAttachments,
  type SaveSessionAttachmentInput,
  setSessionAttachment,
} from './api/sessionAttachments.api';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';

interface SessionAttachmentsDashboardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
}

/**
 * Loads attachments for the selected session and coordinates upload, edit, preview, and delete dialogs.
 * @param props - Query prefix, selected session, and write permission.
 * @example <SessionAttachmentsDashboard queryKey={['sessions']} session={session} canWrite />
 */
export default function SessionAttachmentsDashboard({
  queryKey,
  session,
  canWrite,
}: SessionAttachmentsDashboardProps) {
  const openModal = useOpenModal(session?.id);
  const { query, save, remove } = useSessionDashboardItems({
    queryKey,
    resourceKey: 'attachments',
    session,
    load: getSessionAttachments,
    saveItem: (sessionId, data: SaveSessionAttachmentInput, attachment) => {
      if (attachment) return setSessionAttachment(sessionId, attachment.id, data);
      if ('file' in data) return createSessionAttachment(sessionId, data);
      throw new Error('Select a file.');
    },
    deleteItem: deleteSessionAttachment,
  });

  /** Opens the attachment editor with its session and saved record, if any. */
  const openEditor = (attachment?: SessionAttachment) => {
    if (!session) return;

    openModal(SessionAttachmentModal, { queryKey, session, attachment, onSave: input => save(input, attachment) });
  };

  /** Confirms removal of the selected attachment. */
  const requestDelete = (attachment: SessionAttachment) => {
    openModal(ConfirmModal, {
      title: 'Delete Attachment',
      message: `Delete “${attachment.title}”? This cannot be undone.`,
      action: 'delete',
      onConfirm: () => remove(attachment),
    });
  };

  let content: ReactNode;
  if (session) {
    if (query.error) {
      content = <MessageOverlay inline messages={[{
        message: 'Session attachments unavailable',
        action: { label: 'Retry', onClick: query.refetch },
      }]} />;
    } else if (query.data?.length) {
      content = (
        <div className="session-attachment-list">
          {query.data.map(attachment => <SessionAttachmentRow
            key={attachment.id}
            attachment={attachment}
            onView={() => openModal(SessionAttachmentViewerModal, { attachment })}
            onEdit={canWrite ? () => openEditor(attachment) : undefined}
            onDelete={canWrite ? () => requestDelete(attachment) : undefined}
          />)}
        </div>
      );
    } else {
      content = <p className="empty">No attachments.</p>;
    }
  }

  return <Dashboard
      title="Attachments"
      loading={Boolean(session) && query.isLoading}
      loadingLabel="Loading attachments…"
      emptyMessage="No session selected."
      action={canWrite ? <Button size="sm" variant="secondary" disabled={!session} aria-label="Add attachments" onClick={() => openEditor()}>+ Add</Button> : undefined}
    >
      {content}
  </Dashboard>;
}
