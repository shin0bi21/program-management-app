import type { SetSessionNoteInput, SessionNote } from '../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import ConfirmModal from '../../../../../../common/components/ConfirmModal/ConfirmModal';
import Dashboard from '../../../../../../common/components/Dashboard/Dashboard';
import Modal, { type ModalContentProps } from '../../../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../../../common/components/Modal/hooks/useOpenModal';
import NoteList from '../../../../../../common/features/Notes/NoteList/NoteList';
import SessionNoteModal from '../../SessionNotes/SessionNoteModal/SessionNoteModal';
import {
  deleteSessionNote,
  getSessionNotes,
  setSessionNote,
} from '../../../api/sessions.api';
import useSessionDashboardItems from '../hooks/useSessionDashboardItems';

interface SessionNotesDashboardProps {
  queryKey: readonly unknown[];
  session: Session | null;
  canWrite: boolean;
}

/**
 * Counts the selected session's notes, adds one, and opens the full list.
 * @param props - Query prefix, selected session, and write permission.
 * @example <SessionNotesDashboard queryKey={['sessions']} session={session} canWrite />
 */
export default function SessionNotesDashboard({
  queryKey,
  session,
  canWrite,
}: SessionNotesDashboardProps) {
  const openModal = useOpenModal(session?.id);
  const { query, save } = useSessionNotes(queryKey, session);
  const count = query.data?.length;

  let emptyMessage: string | undefined;
  if (!session) emptyMessage = 'Select a session to view notes.';
  else if (!count) emptyMessage = 'No notes.';

  return <Dashboard
    title="Notes"
    loading={query.isLoading}
    loadingLabel="Loading notes…"
    error={{ message: 'Session notes unavailable', cause: query.error, retry: query.refetch }}
    emptyMessage={emptyMessage}
    details={[{ label: 'Notes', value: count }]}
    actions={[
      {
        label: 'View',
        ariaLabel: 'View notes',
        disabled: !count,
        onClick: () => { if (session) openModal(SessionNotesModal, { queryKey, session, canWrite }); },
      },
      canWrite && {
        label: '+ Add',
        ariaLabel: 'Add notes',
        disabled: !session,
        onClick: () => { if (session) openModal(SessionNoteModal, { session, onSave: input => save(input) }); },
      },
    ]}
  />;
}

interface SessionNotesModalProps extends SessionNotesDashboardProps {
  session: Session;
}

/** Opens the session's full list of notes. */
function SessionNotesModal(data: SessionNotesModalProps) {
  return <Modal data={data} title="Session Notes" content={SessionNoteList} />;
}

/** Lists the session's current notes, so it updates after a save or delete. */
function SessionNoteList({ data: { queryKey, session, canWrite } }: ModalContentProps<SessionNotesModalProps, never>) {
  const openModal = useOpenModal();
  const { query, save, remove } = useSessionNotes(queryKey, session);

  /** Confirms deletion of the selected note. */
  const requestDelete = (note: SessionNote) => {
    openModal(ConfirmModal, {
      title: 'Delete Note',
      message: 'Delete this session note? This cannot be undone.',
      action: 'delete',
      onConfirm: () => remove(note),
    });
  };

  return <NoteList
    notes={query.data ?? []}
    noteLabel="session note"
    emptyMessage="No notes."
    onEdit={canWrite
      ? note => openModal(SessionNoteModal, { session, note, onSave: input => save(input, note) })
      : undefined}
    onDelete={canWrite ? requestDelete : undefined}
    getFooter={({ youth }) => youth.length
      ? `Linked youth: ${youth.map(({ firstName, lastName }) => `${firstName} ${lastName}`).join(', ')}`
      : undefined}
  />;
}

/** Loads and saves one session's notes for the dashboard and its list. */
function useSessionNotes(queryKey: readonly unknown[], session: Session | null) {
  return useSessionDashboardItems({
    queryKey,
    resourceKey: 'notes',
    session,
    load: getSessionNotes,
    saveItem: (sessionId, data: SetSessionNoteInput, note) => setSessionNote(sessionId, data, note?.id),
    deleteItem: deleteSessionNote,
  });
}
