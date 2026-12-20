import { YOUTH_PROFILE_NOTE_CATEGORY_LABELS } from '../../types';
import type { YouthProfileNote } from '../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import NoteCategoryLabel from '../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteDetails from '../../../../common/features/Notes/NoteDetails/NoteDetails';
import Modal, { type ModalContentProps } from '../../../../common/components/Modal/Modal';

/** Presents the saved profile note. */
export default function ProfileNoteDetailsModal(note: YouthProfileNote) {
  return <Modal data={note} title="Profile Note" content={ProfileNoteDetails} />;
}

/** Displays the saved note's category, author, date, and details. */
function ProfileNoteDetails({ data: note }: ModalContentProps<YouthProfileNote, never>) {
  return <NoteDetails
    categoryLabel={<NoteCategoryLabel category={note.category} label={YOUTH_PROFILE_NOTE_CATEGORY_LABELS[note.category]} />}
    createdAt={note.createdAt}
    createdBy={note.createdBy}
    details={note.details}
  />;
}
