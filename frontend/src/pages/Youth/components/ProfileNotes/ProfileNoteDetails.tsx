import { YOUTH_PROFILE_NOTE_CATEGORY_LABELS } from '../../types';
import type { YouthProfileNote } from '../../../../../../backend/src/features/youth/contracts/youthProfileNote.schemas';
import NoteCategoryLabel from '../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteDetails from '../../../../common/features/Notes/NoteDetails/NoteDetails';

interface ProfileNoteDetailsProps {
  note: YouthProfileNote;
}

/**
 * Displays a saved profile note's category, author, date and full details.
 * @param props.note - Saved note to display.
 * @example <ProfileNoteDetails note={note} />
 */
export default function ProfileNoteDetails({ note }: ProfileNoteDetailsProps) {
  return (
    <NoteDetails
      categoryLabel={<NoteCategoryLabel category={note.category} label={YOUTH_PROFILE_NOTE_CATEGORY_LABELS[note.category]} />}
      createdAt={note.createdAt}
      createdBy={note.createdBy}
      details={note.details}
    />
  );
}
