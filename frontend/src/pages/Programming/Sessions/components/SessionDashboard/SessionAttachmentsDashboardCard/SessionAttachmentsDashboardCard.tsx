import type { ReactElement, ReactNode } from 'react';
import Button from '../../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import { DashboardCard } from '../../../../../../common/components/DashboardCard/DashboardCard';
import type { Session } from '../../../../../../common/types/session';
import SessionAttachmentModal from './SessionAttachmentModal/SessionAttachmentModal';
import SessionAttachmentRow from './SessionAttachmentRow/SessionAttachmentRow';
import SessionAttachmentViewerModal from './SessionAttachmentViewerModal/SessionAttachmentViewerModal';
import UnavailableState from '../../../../../../common/components/UnavailableState/UnavailableState';
import {
  createSessionAttachment,
  deleteSessionAttachment,
  getSessionAttachments,
  updateSessionAttachment,
  type SaveSessionAttachmentInput,
} from './api/sessionAttachments.api';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';

interface SessionAttachmentsDashboardCardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
}

/**
 * Loads attachments for the selected session and coordinates upload, edit, preview, and delete dialogs.
 * @param props - Query prefix, selected session, and write permission.
 * @example <SessionAttachmentsDashboardCard queryKey={['sessions']} session={session} canWrite />
 */
export default function SessionAttachmentsDashboardCard({
  queryKey,
  session,
  canWrite,
}: SessionAttachmentsDashboardCardProps): ReactElement {
  const {
    query,
    editorTarget,
    editItem,
    detailItem,
    confirmAction,
    save,
    openAdd,
    openEdit,
    closeEditor,
    setDetailItem,
    requestDelete,
    closeConfirmation,
  } = useSessionDashboardItems({
    queryKey,
    resourceKey: 'attachments',
    session,
    load: getSessionAttachments,
    loadErrorMessage: 'Could not load session attachments.',
    saveItem: (sessionId, data: SaveSessionAttachmentInput, attachment) => {
      if (attachment) return updateSessionAttachment(sessionId, attachment.id, data);
      if ('file' in data) return createSessionAttachment(sessionId, data);
      throw new Error('Select a file.');
    },
    deleteItem: deleteSessionAttachment,
    deleteConfirmation: attachment => ({
      title: 'Delete Attachment',
      message: `Delete “${attachment.title}”? This cannot be undone.`,
      successMessage: 'Attachment successfully deleted.',
    }),
  });

  let content: ReactNode;
  if (session) {
    if (query.error) {
      content = <UnavailableState compact title="Session attachments unavailable" onRetry={query.refetch} />;
    } else if (query.data?.length) {
      content = (
        <div className="session-attachment-list">
          {query.data.map(attachment => <SessionAttachmentRow
            key={attachment.id}
            attachment={attachment}
            onView={() => setDetailItem(attachment)}
            onEdit={canWrite ? () => openEdit(attachment) : undefined}
            onDelete={canWrite ? () => requestDelete(attachment) : undefined}
          />)}
        </div>
      );
    } else {
      content = <p className="dashboard-card__empty">No attachments.</p>;
    }
  }

  return <>
    <DashboardCard
      title="Attachments"
      loading={Boolean(session) && query.isLoading}
      loadingLabel="Loading attachments…"
      emptyMessage="No session selected."
      action={canWrite ? <Button size="sm" variant="secondary" disabled={!session} aria-label="Add attachments" onClick={openAdd}>+ Add</Button> : undefined}
    >
      {content}
    </DashboardCard>
    {editorTarget && (
      <SessionAttachmentModal
        key={`${editorTarget.id}:${editItem?.id ?? 'new'}`}
        queryKey={queryKey}
        session={editorTarget}
        attachment={editItem}
        onSave={save}
        onClose={closeEditor}
      />
    )}
    <SessionAttachmentViewerModal session={session} attachment={detailItem} onClose={() => setDetailItem(null)} />
    <ConfirmModal action={confirmAction} onClose={closeConfirmation} />
  </>;
}
