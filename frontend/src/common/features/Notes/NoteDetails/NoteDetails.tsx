import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarDays, faUser } from '@fortawesome/free-solid-svg-icons';
import type { ReactNode } from 'react';
import { formatShortDate } from '../../../utils/date';
import './NoteDetails.css';

interface NoteDetailsProps {
  categoryLabel: ReactNode;
  createdAt: string;
  createdBy: string | null;
  details?: string | null;
  children?: ReactNode;
}

/**
 * Displays a note's category, author, and date above its optional details and additional content.
 * @param props.createdBy - Author's display name; shows "Staff" when the author is unavailable.
 * @example <NoteDetails categoryLabel={label} createdAt={note.createdAt} createdBy={note.createdBy} details={note.details} />
 */
export default function NoteDetails({
  categoryLabel,
  createdAt,
  createdBy,
  details,
  children,
}: NoteDetailsProps) {
  return (
    <div className="note-details">
      <div className="meta">
        {categoryLabel}
        <span>
          <FontAwesomeIcon icon={faUser} aria-hidden="true" />
          {createdBy || 'Staff'}
        </span>
        <span>
          <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" />
          {formatShortDate(createdAt)}
        </span>
      </div>
      {details && <div className="note-body"><p>{details}</p></div>}
      {children}
    </div>
  );
}
