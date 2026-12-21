import { YOUTH_PROFILE_NOTE_CATEGORY_LABELS } from '../../types';
import type { YouthProfileNote } from '../../../../../../backend/src/features/youth/notes/contracts/youthProfileNotes.schemas';
import NoteCategoryLabel from '../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteRow from '../../../../common/features/Notes/NoteRow/NoteRow';

interface ProfileNoteRowProps {
  note: YouthProfileNote;
  onView: (note: YouthProfileNote) => void;
  onEdit?: (note: YouthProfileNote) => void;
  onDelete?: (note: YouthProfileNote) => void;
}

/**
 * Lists one profile note with its category and date; edit and delete appear only when supplied.
 * @param props - Saved note and the view, edit and delete actions available to the viewer.
 * @example <ProfileNoteRow note={note} onView={openDetails} onEdit={openEditor} />
 */
export default function ProfileNoteRow({
  note,
  onView,
  onEdit,
  onDelete,
}: ProfileNoteRowProps) {
  return (
    <NoteRow
      ariaLabel="profile note"
      categoryLabel={<NoteCategoryLabel category={note.category} label={YOUTH_PROFILE_NOTE_CATEGORY_LABELS[note.category]} />}
      date={note.createdAt}
      onView={() => onView(note)}
      onEdit={onEdit ? () => onEdit(note) : undefined}
      onDelete={onDelete ? () => onDelete(note) : undefined}
    />
  );
}
