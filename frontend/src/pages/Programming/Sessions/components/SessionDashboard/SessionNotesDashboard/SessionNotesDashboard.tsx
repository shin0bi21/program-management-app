import type { SetSessionNoteInput, SessionNote } from '../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import Button from '../../../../../../common/components/Button/Button';
import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import { Dashboard } from '../../../../../../common/components/Dashboard/Dashboard';
import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import SessionNoteDetails from '../../SessionNotes/SessionNoteDetails/SessionNoteDetails';
import SessionNoteModal from '../../SessionNotes/SessionNoteModal/SessionNoteModal';
import SessionNoteRow from '../../SessionNotes/SessionNoteRow/SessionNoteRow';
import MessageOverlay from '../../../../../../common/components/MessageOverlay/MessageOverlay';
import {
  deleteSessionNote,
  getSessionNotes,
  setSessionNote,
} from '../../../api/sessions.api';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';
import './SessionNotesDashboard.css';

interface SessionNotesDashboardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
}

/**
 * Loads notes for the selected session and coordinates add, edit, viewer, and delete dialogs.
 * @param props - Query prefix, selected session, and write permission.
 * @example <SessionNotesDashboard queryKey={['sessions']} session={session} canWrite />
 */
export default function SessionNotesDashboard({
  queryKey,
  session,
  canWrite,
}: SessionNotesDashboardProps) {
  const openModal = useOpenModal(session?.id);
  const { query, save, remove } = useSessionDashboardItems({
    queryKey,
    resourceKey: 'notes',
    session,
    load: getSessionNotes,
    saveItem: (sessionId, data: SetSessionNoteInput, note) => setSessionNote(sessionId, data, note?.id),
    deleteItem: deleteSessionNote,
  });

  /** Opens an editor for the current session and optional existing note. */
  const openEditor = (note?: SessionNote) => {
    if (!session) return;

    openModal(SessionNoteModal, { session, note, onSave: input => save(input, note) });
  };

  /** Confirms deletion of the selected note. */
  const requestDelete = (note: SessionNote) => {
    openModal(ConfirmModal, {
      title: 'Delete Note',
      message: 'Delete this session note? This cannot be undone.',
      action: 'delete',
      onConfirm: () => remove(note),
    });
  };

  let content: ReactNode;
  if (session) {
    if (query.error) {
      content = <MessageOverlay inline messages={[{
        message: 'Session notes unavailable',
        action: { label: 'Retry', onClick: query.refetch },
      }]} />;
    } else if (query.data?.length) {
      const notes = query.data;
      content = (
        <div className="note-list">
          {notes.map((note, index) => <SessionNoteRow
            key={note.id}
            note={note}
            date={note.createdAt}
            onView={() => openModal(SessionNoteDetailsModal, { notes, index })}
            onEdit={canWrite ? openEditor : undefined}
            onDelete={canWrite ? requestDelete : undefined}
          />)}
        </div>
      );
    } else {
      content = <p className="empty">No notes.</p>;
    }
  }

  return <Dashboard
    title="Notes"
    loading={Boolean(session) && query.isLoading}
    loadingLabel="Loading notes…"
    emptyMessage="No session selected."
    action={canWrite ? <Button size="sm" variant="secondary" disabled={!session} aria-label="Add notes" onClick={() => openEditor()}>+ Add</Button> : undefined}
  >
    {content}
  </Dashboard>;
}

interface SessionNoteDetailsModalProps {
  notes: SessionNote[];
  index: number;
}

/** Opens one session note with navigation through the notes available at opening. */
function SessionNoteDetailsModal(data: SessionNoteDetailsModalProps) {
  return <Modal data={data} title="Session Note" content={SessionNoteDetailsBody} />;
}

/** Shows the selected note and puts navigation above its details. */
function SessionNoteDetailsBody({ data }: ModalContentProps<SessionNoteDetailsModalProps, never>) {
  const [index, setIndex] = useState(data.index);

  return <>
    {data.notes.length > 1 && (
      <div className="session-note-navigation" role="group" aria-label="Session note navigation">
        <Button size="sm" variant="secondary" aria-label="Previous session note"
          disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
        </Button>
        <Button size="sm" variant="secondary" aria-label="Next session note"
          disabled={index === data.notes.length - 1} onClick={() => setIndex(index + 1)}>
          <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
        </Button>
      </div>
    )}
    <SessionNoteDetails note={data.notes[index]!} />
  </>;
}
