import type { ReactElement } from 'react';
import Button from '../../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import { DashboardCard } from '../../../../../../common/components/DashboardCard/DashboardCard';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import SessionAttachmentModal from './SessionAttachmentModal/SessionAttachmentModal';
import SessionAttachmentRow from './SessionAttachmentRow/SessionAttachmentRow';
import SessionAttachmentViewerModal from './SessionAttachmentViewerModal/SessionAttachmentViewerModal';
import { type PageMessageChangeHandler } from '../../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import UnavailableState from '../../../../../../common/components/UnavailableState/UnavailableState';
import { deleteSessionAttachment, getSessionAttachments } from '../../../sessions.api';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';

interface SessionAttachmentsDashboardCardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
  onMessageChange?: PageMessageChangeHandler;
}

export default function SessionAttachmentsDashboardCard({
  queryKey,
  session,
  canWrite,
  onMessageChange,
}: SessionAttachmentsDashboardCardProps): ReactElement {
  const {
    query,
    editorTarget,
    editItem,
    detailItem,
    confirmAction,
    reload,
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
    deleteItem: deleteSessionAttachment,
    deleteConfirmation: attachment => ({
      title: 'Delete Attachment',
      message: `Delete “${attachment.title}”? This cannot be undone.`,
      successMessage: 'Attachment successfully deleted.',
    }),
    onMessageChange,
  });

  return <>
    <DashboardCard
      title="Attachments"
      loading={Boolean(session) && query.isLoading}
      loadingLabel="Loading attachments…"
      emptyMessage={session ? 'No attachments.' : 'No session selected.'}
      action={canWrite ? <Button size="sm" variant="secondary" disabled={!session} aria-label="Add attachments" onClick={openAdd}>+ Add</Button> : undefined}
    >
      {session ? query.error ? <UnavailableState compact title="Session attachments unavailable" onRetry={query.refetch} />
        : query.data?.length ? <div className="session-attachment-list">{query.data.map(attachment => <SessionAttachmentRow
          key={attachment.id}
          attachment={attachment}
          onView={() => setDetailItem(attachment)}
          onEdit={canWrite ? () => openEdit(attachment) : undefined}
          onDelete={canWrite ? () => requestDelete(attachment) : undefined}
        />)}</div> : <p className="dashboard-card__empty">No attachments.</p> : undefined}
    </DashboardCard>
    <SessionAttachmentModal queryKey={queryKey} session={editorTarget} attachment={editItem} onClose={closeEditor} onSaved={reload} />
    <SessionAttachmentViewerModal session={session} attachment={detailItem} onClose={() => setDetailItem(null)} />
    <ConfirmModal action={confirmAction} onClose={closeConfirmation} />
  </>;
}
