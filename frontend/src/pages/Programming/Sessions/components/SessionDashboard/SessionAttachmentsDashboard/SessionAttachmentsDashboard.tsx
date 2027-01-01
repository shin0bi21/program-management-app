import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import Dashboard from '../../../../../../common/components/Dashboard/Dashboard';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionAttachment } from '../../../../../../../../backend/src/features/programming/sessions/attachments/contracts/sessionAttachments.schemas';
import SessionAttachmentModal from './SessionAttachmentModal/SessionAttachmentModal';
import SessionAttachmentRow from './SessionAttachmentRow/SessionAttachmentRow';
import SessionAttachmentViewerModal from './SessionAttachmentViewerModal/SessionAttachmentViewerModal';
import {
  createSessionAttachment,
  deleteSessionAttachment,
  getSessionAttachments,
  type SaveSessionAttachmentInput,
  setSessionAttachment,
} from './api/sessionAttachments.api';
import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';

interface SessionAttachmentsDashboardProps {
  queryKey: readonly unknown[];
  session: Session | null;
}

/**
 * Counts the selected session's attachments, adds one, and opens the full list.
 * @param props - Query prefix and selected session.
 * @example <SessionAttachmentsDashboard queryKey={['sessions']} session={session} />
 */
export default function SessionAttachmentsDashboard({ queryKey, session }: SessionAttachmentsDashboardProps) {
  const openModal = useOpenModal(session?.id);
  const { query, save } = useSessionAttachments(queryKey, session);
  const count = query.data?.length;

  let emptyMessage: string | undefined;
  if (!session) emptyMessage = 'Select a session to view attachments.';
  else if (!count) emptyMessage = 'No attachments.';

  return <Dashboard
    title="Attachments"
    loading={query.isLoading}
    loadingLabel="Loading attachments…"
    error={{ message: 'Session attachments unavailable', cause: query.error, retry: query.refetch }}
    emptyMessage={emptyMessage}
    details={[{ label: 'Attachments', value: count }]}
    actions={[
      {
        label: 'View',
        ariaLabel: 'View attachments',
        disabled: !count,
        onClick: () => { if (session) openModal(SessionAttachmentsModal, { queryKey, session }); },
      },
      {
        label: '+ Add',
        ariaLabel: 'Add attachments',
        disabled: !session,
        onClick: () => { if (session) openModal(SessionAttachmentModal, { queryKey, session, onSave: input => save(input) }); },
      },
    ]}
  />;
}

interface SessionAttachmentsModalProps extends SessionAttachmentsDashboardProps {
  session: Session;
}

/** Opens the session's full list of attachments. */
function SessionAttachmentsModal(data: SessionAttachmentsModalProps) {
  return <Modal data={data} title="Session Attachments" content={SessionAttachmentList} />;
}

/** Lists the session's current attachments, so it updates after a save or delete, and opens the requested action. */
function SessionAttachmentList({ data: { queryKey, session } }: ModalContentProps<SessionAttachmentsModalProps, never>) {
  const openModal = useOpenModal();
  const { query, save, remove } = useSessionAttachments(queryKey, session);

  /** Confirms removal of the selected attachment. */
  const requestDelete = (attachment: SessionAttachment) => {
    openModal(ConfirmModal, {
      title: 'Delete Attachment',
      message: `Delete “${attachment.title}”? This cannot be undone.`,
      action: 'delete',
      onConfirm: () => remove(attachment),
    });
  };

  if (!query.data?.length) return <p className="empty-state">No attachments.</p>;

  return <div className="session-attachment-list">
    {query.data.map(attachment => <SessionAttachmentRow
      key={attachment.id}
      attachment={attachment}
      onView={() => openModal(SessionAttachmentViewerModal, { attachment })}
      onEdit={() => openModal(SessionAttachmentModal, { queryKey, session, attachment, onSave: input => save(input, attachment) })}
      onDelete={() => requestDelete(attachment)}
    />)}
  </div>;
}

/** Loads and saves one session's attachments for the dashboard and its list. */
function useSessionAttachments(queryKey: readonly unknown[], session: Session | null) {
  return useSessionDashboardItems({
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
}
