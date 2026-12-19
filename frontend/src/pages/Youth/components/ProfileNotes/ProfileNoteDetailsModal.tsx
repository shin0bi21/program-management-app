import { YOUTH_PROFILE_NOTE_CATEGORY_LABELS } from '../../types';
import type { YouthProfileNote } from '../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import NoteCategoryLabel from '../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteDetails from '../../../../common/features/Notes/NoteDetails/NoteDetails';

import Button from '../../../../common/components/Button/Button';
import Modal, { type ModalContentProps } from '../../../../common/components/Modal/Modal';
import useOpenModal from '../../../../common/components/Modal/hooks/useOpenModal';
import ProfileNoteModal, { type ProfileNoteModalProps } from './ProfileNoteModal';

interface ProfileNoteDetailsModalProps {
  note: YouthProfileNote;
  editor?: ProfileNoteModalProps;
}

/** Presents the saved note with editing available to authorized callers. */
export default function ProfileNoteDetailsModal(data: ProfileNoteDetailsModalProps) {
  return <Modal data={data} title="Profile Note" content={ProfileNoteDetails} />;
}

/** Displays the note and opens its editor in place of the details dialog. */
function ProfileNoteDetails({ data: { note, editor } }: ModalContentProps<ProfileNoteDetailsModalProps, never>) {
  const openModal = useOpenModal();

  return <NoteDetails
    categoryLabel={<NoteCategoryLabel category={note.category} label={YOUTH_PROFILE_NOTE_CATEGORY_LABELS[note.category]} />}
    createdAt={note.createdAt}
    createdBy={note.createdBy}
    details={note.details}
  >
    {editor && <div><Button onClick={() => openModal(ProfileNoteModal, editor, { replaceCurrent: true })}>Edit</Button></div>}
  </NoteDetails>;
}
