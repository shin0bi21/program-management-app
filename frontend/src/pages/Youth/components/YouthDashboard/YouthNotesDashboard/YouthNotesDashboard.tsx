import type { YouthProfile } from '../../../../../../../backend/src/features/youth/common/contracts/youth.schemas';
import type { YouthProfileNoteReferenceData } from '../../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import Dashboard from '../../../../../common/components/Dashboard/Dashboard';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../../common/components/Modal/hooks/useOpenModal';
import NoteList from '../../../../../common/features/Notes/NoteList/NoteList';
import useProfileNotes from '../../ProfileNotes/useProfileNotes';
import useYouthProfileNotesData from './hooks/useYouthProfileNotesData';

interface YouthNotesDashboardProps {
  youth: YouthProfile | null;
  canWrite: boolean;
}

/**
 * Counts the selected youth's profile notes by category, adds one, and opens one category or the full list.
 * @param props - Selected youth, or null when no row is selected, and note write permission.
 * @example <YouthNotesDashboard youth={selection.selectedProfile} canWrite />
 */
export default function YouthNotesDashboard({ youth, canWrite }: YouthNotesDashboardProps) {
  const youthId = youth?.id ?? null;
  const openModal = useOpenModal(youth?.id);
  const { notes, categories, loading, error, retry } = useYouthProfileNotesData(youthId);
  const { openEditor } = useProfileNotes(youthId);

  /** Opens the youth's notes, limited to one category when its label was chosen. */
  const openNotes = (category?: NoteCategory) => {
    if (youth) openModal(YouthNotesModal, { youthId: youth.id, category, canWrite });
  };

  let emptyMessage: string | undefined;
  if (!youth) emptyMessage = 'Select a youth to view notes.';
  else if (!notes?.length) emptyMessage = 'No profile notes recorded.';

  return <Dashboard
    title="Profile Notes"
    loading={loading}
    loadingLabel="Loading profile notes…"
    error={{ message: 'Profile notes unavailable', cause: error, retry }}
    emptyMessage={emptyMessage}
    details={categories?.map(category => {
      const count = notes?.filter(note => note.category === category.id).length;
      return { label: category.name, value: count, onClick: count ? () => openNotes(category) : undefined };
    })}
    actions={[
      { label: 'View', ariaLabel: 'View profile notes', disabled: !notes?.length, onClick: () => openNotes() },
      canWrite && { label: '+ Add', ariaLabel: 'Add profile note', disabled: !youth, onClick: () => openEditor('new') },
    ]}
  />;
}

type NoteCategory = YouthProfileNoteReferenceData['categories'][number];

interface YouthNotesModalProps {
  youthId: YouthProfile['id'];
  category?: NoteCategory;
  canWrite: boolean;
}

/** Opens the youth's profile notes, or only those in the chosen category. */
function YouthNotesModal(data: YouthNotesModalProps) {
  return <Modal data={data} title={data.category ? `${data.category.name} Notes` : 'Profile Notes'} content={YouthNoteList} />;
}

/** Lists the youth's current notes, so it updates after a save or delete. */
function YouthNoteList({ data: { youthId, category, canWrite } }: ModalContentProps<YouthNotesModalProps, never>) {
  const { notes = [] } = useYouthProfileNotesData(youthId);
  const { openEditor, requestDelete } = useProfileNotes(youthId);

  return <NoteList
    notes={category ? notes.filter(note => note.category === category.id) : notes}
    noteLabel="profile note"
    emptyMessage={`No ${category ? category.name.toLowerCase() : 'profile'} notes recorded.`}
    showAuthor={false}
    onEdit={canWrite ? note => openEditor(note) : undefined}
    onDelete={canWrite ? requestDelete : undefined}
  />;
}
