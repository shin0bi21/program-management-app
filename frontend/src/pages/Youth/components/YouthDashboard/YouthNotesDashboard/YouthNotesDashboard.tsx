import type { ReactNode } from 'react';
import useYouthProfileNotesData from './hooks/useYouthProfileNotesData';
import Button from '../../../../../common/components/Button/Button';
import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import type { YouthProfileNote } from '../../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import ProfileNoteRow from '../../ProfileNotes/ProfileNoteRow';
import MessageOverlay from '../../../../../common/components/MessageOverlay/MessageOverlay';

interface YouthNotesDashboardProps {
  youthId: string | null;
  onSelectProfileNote: (note: YouthProfileNote) => void;
  canManageProfileNotes: boolean;
  onAddProfileNote: () => void;
  onEditProfileNote: (note: YouthProfileNote) => void;
  onDeleteProfileNote: (note: YouthProfileNote) => void;
}

/**
 * Loads and displays profile notes for the selected youth.
 * @param props.youthId - Selected youth ID; null displays the no-selection state.
 * @param props - Permission-gated note actions.
 * @example <YouthNotesDashboard youthId={selectedYouthId} {...noteActions} />
 */
export default function YouthNotesDashboard({
  youthId, onSelectProfileNote, canManageProfileNotes, onAddProfileNote, onEditProfileNote,
  onDeleteProfileNote,
}: YouthNotesDashboardProps) {
  const { notes, loading, error, retry } = useYouthProfileNotesData(youthId);
  const selected = youthId !== null;

  let content: ReactNode;
  if (!selected) content = <p className="dashboard__empty">Select a row to view notes.</p>;
  else if (error) content = <MessageOverlay inline messages={[{
    message: 'Profile notes unavailable',
    details: error,
    action: { label: 'Retry', onClick: retry },
  }]} />;
  else if (!notes.length) content = <p className="dashboard__empty">No profile notes recorded.</p>;
  else content = <div className="note-list">{notes.map(note => (
    <ProfileNoteRow
      key={note.id}
      note={note}
      onView={onSelectProfileNote}
      onEdit={canManageProfileNotes ? onEditProfileNote : undefined}
      onDelete={canManageProfileNotes ? onDeleteProfileNote : undefined}
    />
  ))}</div>;

  return (
    <Dashboard
      title="Notes"
      loading={loading}
      loadingLabel="Loading profile notes…"
      action={canManageProfileNotes ? <Button size="sm" variant="secondary" aria-label="Add profile note" disabled={!selected} onClick={onAddProfileNote}>+ Add</Button> : undefined}
    >
      {content}
    </Dashboard>
  );
}
