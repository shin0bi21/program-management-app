import type { ReactNode } from 'react';
import usePageMessageReporter from '../../../../../common/components/PageMessageOverlay/usePageMessageReporter';
import useYouthProfileNotesData from './hooks/useYouthProfileNotesData';
import Button from '../../../../../common/components/Button/Button';
import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import type { YouthProfileNote } from '../../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import ProfileNoteRow from '../../ProfileNotes/ProfileNoteRow';
import UnavailableState from '../../../../../common/components/UnavailableState/UnavailableState';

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
  usePageMessageReporter(undefined, error, { label: 'Retry', onClick: retry });

  let content: ReactNode;
  if (!selected) content = <p className="dashboard__empty">Select a row to view notes.</p>;
  else if (error) content = <UnavailableState compact title="Profile notes unavailable" onRetry={retry} />;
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
