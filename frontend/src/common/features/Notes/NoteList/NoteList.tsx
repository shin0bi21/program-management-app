import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
import Button from '../../../components/Button/Button';
import { formatShortDate } from '../../../utils/date';
import NoteCategoryLabel from '../NoteCategoryLabel/NoteCategoryLabel';
import './NoteList.css';

interface Note {
  id: string;
  category: string;
  categoryLabel?: string;
  details: string;
  createdAt: string;
  createdBy: string;
}

interface NoteListProps<TNote extends Note> {
  notes: readonly TNote[];
  noteLabel: string;
  emptyMessage: string;
  showAuthor?: boolean;
  onEdit?: (note: TNote) => void;
  onDelete?: (note: TNote) => void;
  getFooter?: (note: TNote) => string | undefined;
}

/**
 * Shows each note in full under the date it was written, with any permitted Edit and Delete actions.
 * @param props.notes - Notes in display order, newest first. The category badge is left out when a note has no label.
 * @param props.noteLabel - Note kind used in action names, e.g. "profile note" gives "Edit profile note".
 * @param props.showAuthor - Shows who wrote each note.
 * @param props.onEdit - Shows Edit when provided; omit it when the user cannot change notes.
 * @param props.onDelete - Shows Delete when provided; omit it when the user cannot delete notes.
 * @param props.getFooter - Extra line under a note, such as its linked youth.
 * @example <NoteList notes={notes} noteLabel="profile note" emptyMessage="No profile notes recorded." onEdit={openEditor} />
 */
export default function NoteList<TNote extends Note>({
  notes,
  noteLabel,
  emptyMessage,
  showAuthor = true,
  onEdit,
  onDelete,
  getFooter,
}: NoteListProps<TNote>) {
  if (!notes.length) return <p className="empty-state">{emptyMessage}</p>;

  return <div className="note-list">
    {groupByDate(notes).map(([date, dateNotes]) => <section key={date} aria-label={date}>
      <h3>{date}</h3>
      {dateNotes.map(note => {
        const footer = getFooter?.(note);

        return <article key={note.id} className="note">
          <div className="meta">
            {note.categoryLabel && <NoteCategoryLabel category={note.category} label={note.categoryLabel} />}
            {showAuthor && <span>{note.createdBy}</span>}
            <div className="actions">
              {onEdit && <Button size="icon" variant="ghost" aria-label={`Edit ${noteLabel}`} title="Edit note" onClick={() => onEdit(note)}>
                <FontAwesomeIcon icon={faPen} aria-hidden="true" />
              </Button>}
              {onDelete && <Button size="icon" variant="ghost-danger" aria-label={`Delete ${noteLabel}`} title="Delete note" onClick={() => onDelete(note)}>
                <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
              </Button>}
            </div>
          </div>
          <p>{note.details}</p>
          {footer && <p className="footer">{footer}</p>}
        </article>;
      })}
    </section>)}
  </div>;
}

/** Groups notes under their Eastern date, keeping their order. @example groupByDate(notes)[0] // ['Jul 1, 2026', [note]] */
function groupByDate<TNote extends Note>(notes: readonly TNote[]) {
  const groups = new Map<string, TNote[]>();
  for (const note of notes) {
    const date = formatShortDate(note.createdAt);
    groups.set(date, [...groups.get(date) ?? [], note]);
  }
  return [...groups];
}
