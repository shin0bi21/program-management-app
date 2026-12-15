import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCalendarDays, faUser } from '@fortawesome/free-solid-svg-icons';
import type { ReactElement, ReactNode } from 'react';
import { formatShortDate } from '../../../utils/date';
import './NoteDetails.css';

interface NoteDetailsProps {
  categoryLabel: ReactNode;
  createdAt: string;
  createdBy: string | null;
  context?: ReactNode;
  details?: string | null;
  children?: ReactNode;
}

/**
 * Displays a note's category, author, and date above its optional context, details, and actions.
 * @param props.createdBy - Author's display name; shows "Staff" when the author is unavailable.
 * @example <NoteDetails categoryLabel={label} createdAt={note.createdAt} createdBy={note.createdBy} details={note.details} />
 */
export default function NoteDetails({
  categoryLabel,
  createdAt,
  createdBy,
  context,
  details,
  children,
}: NoteDetailsProps): ReactElement {
  return (
    <div className="note-details">
      <div className="note-details__meta">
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
      {context && <div className="note-details__context">{context}</div>}
      {details && <div className="note-details__body"><p>{details}</p></div>}
      {children}
    </div>
  );
}
