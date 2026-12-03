import type { ReactElement, ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import Button from '../../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import { DashboardCard } from '../../../../../../common/components/DashboardCard/DashboardCard';
import Modal from '../../../../../../common/components/Modal/Modal';
import SessionNoteDetails from '../../SessionNoteDetails/SessionNoteDetails';
import SessionNoteModal from '../../SessionNoteModal/SessionNoteModal';
import SessionNoteRow from '../../SessionNoteRow/SessionNoteRow';
import type { Session } from '../../../../../../common/types/session';
import UnavailableState from '../../../../../../common/components/UnavailableState/UnavailableState';
import {
  createSessionNote,
  deleteSessionNote,
  getSessionNotes,
  updateSessionNote,
  type SessionNoteInput,
} from '../../../api/sessions.api';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';
import './SessionNotesDashboardCard.css';

interface SessionNotesDashboardCardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
}

/**
 * Loads notes for the selected session and coordinates add, edit, viewer, and delete dialogs.
 * @param props - Query prefix, selected session, and write permission.
 * @example <SessionNotesDashboardCard queryKey={['sessions']} session={session} canWrite />
 */
export default function SessionNotesDashboardCard({
  queryKey,
  session,
  canWrite,
}: SessionNotesDashboardCardProps): ReactElement {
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
    resourceKey: 'notes',
    session,
    load: getSessionNotes,
    loadErrorMessage: 'Could not load session notes.',
    saveItem: (sessionId, data: SessionNoteInput, note) => (
      note ? updateSessionNote(sessionId, note.id, data) : createSessionNote(sessionId, data)
    ),
    deleteItem: deleteSessionNote,
    deleteConfirmation: () => ({
      title: 'Delete Note',
      message: 'Delete this session note? This cannot be undone.',
      successMessage: 'Session note successfully deleted.',
    }),
  });

  const notes = query.data ?? [];
  const detailNoteIndex = detailItem
    ? notes.findIndex(note => note.id === detailItem.id)
    : -1;
  const showDetailNavigation = notes.length > 1 && detailNoteIndex >= 0;
  const showPreviousNote = () => setDetailItem(notes[detailNoteIndex - 1] ?? detailItem);
  const showNextNote = () => setDetailItem(notes[detailNoteIndex + 1] ?? detailItem);

  let content: ReactNode;
  if (session) {
    if (query.error) {
      content = <UnavailableState compact title="Session notes unavailable" onRetry={query.refetch} />;
    } else if (query.data?.length) {
      content = (
        <div className="note-list">
          {query.data.map(note => <SessionNoteRow
            key={note.id}
            note={note}
            date={note.createdAt}
            onView={setDetailItem}
            onEdit={canWrite ? openEdit : undefined}
            onDelete={canWrite ? requestDelete : undefined}
          />)}
        </div>
      );
    } else {
      content = <p className="dashboard-card__empty">No notes.</p>;
    }
  }

  return <>
    <DashboardCard
      title="Notes"
      loading={Boolean(session) && query.isLoading}
      loadingLabel="Loading notes…"
      emptyMessage="No session selected."
      action={canWrite ? <Button size="sm" variant="secondary" disabled={!session} aria-label="Add notes" onClick={openAdd}>+ Add</Button> : undefined}
    >
      {content}
    </DashboardCard>
    {editorTarget && (
      <SessionNoteModal
        key={`${editorTarget.id}:${editItem?.id ?? 'new'}`}
        session={editorTarget}
        note={editItem}
        onSave={save}
        onClose={closeEditor}
      />
    )}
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
