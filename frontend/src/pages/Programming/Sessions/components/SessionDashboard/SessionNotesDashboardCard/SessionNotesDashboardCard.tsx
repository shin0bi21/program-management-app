import type { ReactElement } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import Button from '../../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import { DashboardCard } from '../../../../../../common/components/DashboardCard/DashboardCard';
import Modal from '../../../../../../common/components/Modal/Modal';
import SessionNoteDetails from '../../SessionNoteDetails/SessionNoteDetails';
import SessionNoteModal from '../../SessionNoteModal/SessionNoteModal';
import SessionNoteRow from '../../SessionNoteRow/SessionNoteRow';
import type { Session } from '../../../../../../common/features/programming/sessions/types';
import { type PageMessageChangeHandler } from '../../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import UnavailableState from '../../../../../../common/components/UnavailableState/UnavailableState';
import { deleteSessionNote, getSessionNotes } from '../../../sessions.api';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';
import './SessionNotesDashboardCard.css';

interface SessionNotesDashboardCardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
  onMessageChange?: PageMessageChangeHandler;
}

export default function SessionNotesDashboardCard({
  queryKey,
  session,
  canWrite,
  onMessageChange,
}: SessionNotesDashboardCardProps): ReactElement {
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
    resourceKey: 'notes',
    session,
    load: getSessionNotes,
    loadErrorMessage: 'Could not load session notes.',
    deleteItem: deleteSessionNote,
    deleteConfirmation: () => ({
      title: 'Delete Note',
      message: 'Delete this session note? This cannot be undone.',
      successMessage: 'Session note successfully deleted.',
    }),
    onMessageChange,
  });

  const notes = query.data ?? [];
  const detailNoteIndex = detailItem
    ? notes.findIndex(note => note.id === detailItem.id)
    : -1;
  const showDetailNavigation = notes.length > 1 && detailNoteIndex >= 0;
  const showPreviousNote = () => setDetailItem(notes[detailNoteIndex - 1] ?? detailItem);
  const showNextNote = () => setDetailItem(notes[detailNoteIndex + 1] ?? detailItem);

  return <>
    <DashboardCard
      title="Notes"
      loading={Boolean(session) && query.isLoading}
      loadingLabel="Loading notes…"
      emptyMessage={session ? 'No notes.' : 'No session selected.'}
      action={canWrite ? <Button size="sm" variant="secondary" disabled={!session} aria-label="Add notes" onClick={openAdd}>+ Add</Button> : undefined}
    >
      {session ? query.error ? <UnavailableState compact title="Session notes unavailable" onRetry={query.refetch} />
        : query.data?.length ? <div className="note-list">{query.data.map(note => <SessionNoteRow
          key={note.id}
          note={note}
          date={note.createdAt}
          onView={setDetailItem}
          onEdit={canWrite ? openEdit : undefined}
          onDelete={canWrite ? requestDelete : undefined}
        />)}</div> : <p className="dashboard-card__empty">No notes.</p> : undefined}
    </DashboardCard>
    <SessionNoteModal session={editorTarget} note={editItem} onClose={closeEditor} onSaved={reload} />
    <Modal
      isOpen={detailItem !== null}
      onClose={() => setDetailItem(null)}
      title="Session Note"
      footer={<>
        {showDetailNavigation && (
          <div className="session-note-navigation" role="group" aria-label="Session note navigation">
            <Button
              size="sm"
              variant="secondary"
              aria-label="Previous session note"
              disabled={detailNoteIndex === 0}
              onClick={showPreviousNote}
            >
              <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
            </Button>
            <span className="session-note-navigation__position" aria-live="polite">
              {detailNoteIndex + 1} of {notes.length}
            </span>
            <Button
              size="sm"
              variant="secondary"
              aria-label="Next session note"
              disabled={detailNoteIndex === notes.length - 1}
              onClick={showNextNote}
            >
              <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
            </Button>
          </div>
        )}
        <Button variant="secondary" onClick={() => setDetailItem(null)}>Close</Button>
      </>}
    >
      {detailItem && <SessionNoteDetails note={detailItem} />}
    </Modal>
    <ConfirmModal action={confirmAction} onClose={closeConfirmation} />
  </>;
}
