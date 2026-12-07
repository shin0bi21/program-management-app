import type { ReactElement } from 'react';
import { YOUTH_PROFILE_NOTE_CATEGORY_LABELS, type YouthProfileNote } from '../../types';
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
export default function ProfileNoteDetails({ note }: ProfileNoteDetailsProps): ReactElement {
  return (
    <NoteDetails
      categoryLabel={<NoteCategoryLabel category={note.category} label={YOUTH_PROFILE_NOTE_CATEGORY_LABELS[note.category]} />}
      createdAt={note.createdAt}
      createdByName={note.createdByName}
      details={note.details}
    />
  );
}
