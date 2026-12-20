import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import NoteCategoryLabel from '../../../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteRow from '../../../../../../common/features/Notes/NoteRow/NoteRow';
import type { SessionNote } from '../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import { getSessionNoteCategoryLabel } from '../utils/sessionNoteCategories';

interface SessionNoteRowProps<TNote extends SessionNote> {
  note: TNote;
  date: string;
  onView: (note: TNote) => void;
  onEdit?: (note: TNote) => void;
  onDelete?: (note: TNote) => void;
  deleteActionLabel?: string;
  deleteActionIcon?: IconDefinition;
}

/**
 * Displays one session note summary row with category badge, date, and view/edit/delete actions.
 * @param props - Saved note, display date, and optional action handlers.
 * @example <SessionNoteRow note={note} date={note.createdAt} onView={openDetails} />
 */
export default function SessionNoteRow<TNote extends SessionNote>({
  note,
  date,
  onView,
  onEdit,
  onDelete,
  deleteActionLabel,
  deleteActionIcon,
}: SessionNoteRowProps<TNote>) {
  return (
    <NoteRow
      ariaLabel="session note"
      categoryLabel={<NoteCategoryLabel category={note.category} label={getSessionNoteCategoryLabel(note.category)} />}
      date={date}
      onView={() => onView(note)}
      onEdit={onEdit ? () => onEdit(note) : undefined}
      onDelete={onDelete ? () => onDelete(note) : undefined}
      deleteActionLabel={deleteActionLabel}
      deleteActionIcon={deleteActionIcon}
    />
  );
}
