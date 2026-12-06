import type { ReactElement } from 'react';
import { faLinkSlash } from '@fortawesome/free-solid-svg-icons';
import SessionNoteRow from '../../../../Programming/Sessions/components/SessionNotes/SessionNoteRow/SessionNoteRow';
import type { SessionNote } from '../../../../Programming/Sessions/types';

interface SessionNoteCardProps {
  note: SessionNote;
  onView: () => void;
  onEdit?: () => void;
  onUnlink?: () => void;
}

/**
 * Displays one session note row inside a youth attendance item with an unlink action.
 * @param props - Saved session note and view/edit/unlink handlers.
 * @example <SessionNoteCard note={note} onView={openDetails} onUnlink={requestUnlink} />
 */
export default function SessionNoteCard({
  note,
  onView,
  onEdit,
  onUnlink,
}: SessionNoteCardProps): ReactElement {
  return <SessionNoteRow
    note={note}
    date={note.createdAt}
    onView={onView}
    onEdit={onEdit}
    onDelete={onUnlink}
    deleteActionLabel="Unlink session note"
    deleteActionIcon={faLinkSlash}
  />;
}
