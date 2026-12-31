import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
import type { ReactNode } from 'react';
import Button from '../../../components/Button/Button';
import { formatShortDate } from '../../../utils/date';
import './NoteRow.css';

interface NoteRowProps {
  ariaLabel: string;
  categoryLabel: ReactNode;
  date: string;
  onView: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  compact?: boolean;
}

/**
 * Displays one note's category and date with View and any permitted Edit or Delete actions.
 * @param props.ariaLabel - Note kind used in action names, e.g. "profile note" gives "Edit profile note".
 * @param props.onEdit - Shows Edit when provided; omit it when the user cannot change the note.
 * @param props.onDelete - Shows Delete when provided; omit it when the user cannot delete the note.
 * @example <NoteRow ariaLabel="profile note" categoryLabel={label} date={note.createdAt} onView={view} />
 */
export default function NoteRow({
  ariaLabel,
  categoryLabel,
  date,
  onView,
  onEdit,
  onDelete,
  compact = false,
}: NoteRowProps) {
  return (
    <article className={`note-row${compact ? ' compact' : ''}`}>
      <div className="summary">
        {categoryLabel}
        <span className="date">{formatShortDate(date)}</span>
      </div>
      <div className="actions">
        <Button size="icon" variant="ghost" aria-label={`View ${ariaLabel}`} title="View note" onClick={onView}>
          <FontAwesomeIcon icon={faEye} aria-hidden="true" />
        </Button>
        {onEdit &&
          <Button size="icon" variant="ghost" aria-label={`Edit ${ariaLabel}`} title="Edit note" onClick={onEdit}>
            <FontAwesomeIcon icon={faPen} aria-hidden="true" />
          </Button>
        }
        {onDelete &&
          <Button size="icon" variant="ghost-danger" aria-label={`Delete ${ariaLabel}`} title={`Delete ${ariaLabel}`} onClick={onDelete}>
            <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
          </Button>
        }
      </div>
    </article>
  );
}
