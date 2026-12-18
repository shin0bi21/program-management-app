import NoteCategoryLabel from '../../../../../../common/features/Notes/NoteCategoryLabel/NoteCategoryLabel';
import NoteDetails from '../../../../../../common/features/Notes/NoteDetails/NoteDetails';
import type { SessionNote } from '../../../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import { getSessionNoteCategoryLabel } from '../utils/sessionNoteCategories';
import './SessionNoteDetails.css';

interface SessionNoteDetailsProps {
  note: SessionNote;
}

/**
 * Displays a saved session note's category, metadata, details, and linked youth list.
 * @param props - Complete session note.
 * @example <SessionNoteDetails note={note} />
 */
export default function SessionNoteDetails({
  note,
}: SessionNoteDetailsProps) {
  return (
    <NoteDetails
      categoryLabel={<NoteCategoryLabel category={note.category} label={getSessionNoteCategoryLabel(note.category)} />}
      createdAt={note.createdAt}
      createdBy={note.createdBy}
      details={note.details}
    >
      {note.youth.length > 0 && (
        <section className="session-note-details__youth">
          <h3>Linked youth</h3>
          <div className="session-note-details__youth-list">
            {note.youth.map(youth => (
              <span key={youth.youthId}>{youth.firstName} {youth.lastName}</span>
            ))}
          </div>
        </section>
      )}
    </NoteDetails>
  );
}
