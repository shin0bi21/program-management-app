import Checklist from '../../../../../../common/components/Checklist/Checklist';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import type { SessionNote } from '../../../../../../../../backend/src/features/programming/sessions/notes/contracts/sessionNotes.schemas';
import type { SessionRosterMember } from '../../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';

interface SessionYouthChecklistProps {
  enrollmentRequired: Session['enrollmentRequired'];
  roster: readonly SessionRosterMember[];
  savedYouth: SessionNote['youth'] | undefined;
  selectedYouthIds: readonly string[];
  loading: boolean;
  error?: string;
  onChange: (youthIds: string[]) => void;
}

/**
 * Displays optional session roster checkboxes for linking youth to a note or attachment.
 * @param props - Session enrollment mode, loaded roster, youth already linked to the record, checked IDs, and the callback receiving the complete selection.
 * @example <SessionYouthChecklist enrollmentRequired roster={roster} savedYouth={note?.youth} selectedYouthIds={ids} loading={false} onChange={setIds} />
 */
export default function SessionYouthChecklist({
  enrollmentRequired,
  roster,
  savedYouth,
  selectedYouthIds,
  loading,
  error,
  onChange,
}: SessionYouthChecklistProps) {
  return (
    <fieldset className="form-field-group">
      <legend>Link youth</legend>
      <Checklist
        variant="form"
        ariaLabel="Link youth"
        options={roster.map(youth => ({ id: youth.youthId, label: `${youth.firstName} ${youth.lastName}` }))}
        savedOptions={savedYouth?.map(youth => ({ id: youth.youthId, label: `${youth.firstName} ${youth.lastName}` }))}
        selectedIds={selectedYouthIds}
        onChange={onChange}
        loading={loading}
        error={error}
        emptyMessage={enrollmentRequired ? 'No youth are enrolled in this cycle.' : 'No youth have checked into this session yet.'}
      />
    </fieldset>
  );
}
