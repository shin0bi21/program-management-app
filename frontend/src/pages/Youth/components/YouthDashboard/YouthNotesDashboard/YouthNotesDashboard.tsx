import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import Button from '../../../../../common/components/Button/Button';
import { Dashboard } from '../../../../../common/components/Dashboard/Dashboard';
import ProfileNoteRow from '../../ProfileNotes/ProfileNoteRow';
import useProfileNotes from '../../ProfileNotes/useProfileNotes';
import useYouthProfileNotesData from './hooks/useYouthProfileNotesData';

interface YouthNotesDashboardProps {
  youth: YouthProfile | null;
  canWrite: boolean;
}

/**
 * Displays the selected youth's profile notes and opens the requested note action.
 * @param props - Selected youth, or null when no row is selected, and note write permission.
 * @example <YouthNotesDashboard youth={selection.selectedProfile} canWrite />
 */
export default function YouthNotesDashboard({ youth, canWrite }: YouthNotesDashboardProps) {
  const youthId = youth?.id ?? null;
  const { notes, loading, error, retry } = useYouthProfileNotesData(youthId);
  const { openDetails, openEditor, requestDelete } = useProfileNotes(youthId);

  const content = notes.length ? <div className="note-list">
    {notes.map(note => <ProfileNoteRow
      key={note.id}
      note={note}
      onView={openDetails}
      onEdit={canWrite ? openEditor : undefined}
      onDelete={canWrite ? requestDelete : undefined}
    />)}
  </div> : undefined;

  return <Dashboard
    title="Notes"
    loading={loading}
    loadingLabel="Loading profile notes…"
    error={{ message: 'Profile notes unavailable', cause: error, retry }}
    emptyMessage={youth ? 'No profile notes recorded.' : 'Select a youth to view notes.'}
    action={canWrite ? <Button size="sm" variant="secondary" aria-label="Add profile note" disabled={!youth} onClick={() => openEditor('new')}>+ Add</Button> : undefined}
  >
    {content}
  </Dashboard>;
}
