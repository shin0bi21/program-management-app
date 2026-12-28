import type { SessionNote } from '../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import Modal, { type ModalContentProps } from '../../../../../common/components/Modal/Modal';
import SessionNoteDetails from '../../../../Programming/Sessions/components/SessionNotes/SessionNoteDetails/SessionNoteDetails';

/** Presents the selected session note from within attendance. */
export default function YouthSessionNoteDetailsModal(note: SessionNote) {
  return <Modal data={note} title="Session Note" content={NoteDetails} />;
}

function NoteDetails({ data }: ModalContentProps<SessionNote, never>) {
  return <SessionNoteDetails note={data} />;
}
