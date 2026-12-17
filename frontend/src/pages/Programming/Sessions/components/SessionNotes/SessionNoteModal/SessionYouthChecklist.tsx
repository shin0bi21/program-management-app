import Checklist from '../../../../../../common/components/Checklist/Checklist';
import FormFieldGroup from '../../../../../../common/components/FormField/FormFieldGroup';
import type { Session } from '../../../../../../../../backend/src/contracts/programming/sessions/session.schemas';
import type { SessionRosterMember } from '../../../types';

interface SessionYouthChecklistProps {
  enrollmentRequired: Session['enrollmentRequired'];
  roster: readonly SessionRosterMember[];
  selectedYouthIds: readonly string[];
  loading: boolean;
  error?: string;
  className?: string;
  onChange: (youthIds: string[]) => void;
}

/**
 * Displays optional session roster checkboxes for linking youth to a note or attachment.
 * @param props - Session enrollment mode, loaded roster, checked IDs, and the callback receiving the complete selection.
 * @example <SessionYouthChecklist enrollmentRequired roster={roster} selectedYouthIds={ids} loading={false} onChange={setIds} />
 */
export default function SessionYouthChecklist({
  enrollmentRequired,
  roster,
  selectedYouthIds,
  loading,
  error,
  className = 'session-note-youth',
  onChange,
}: SessionYouthChecklistProps) {
  return (
    <FormFieldGroup label="Link youth" className={className}>
      <Checklist
        variant="form"
        ariaLabel="Link youth"
        options={roster.map(youth => ({ id: youth.youthId, label: `${youth.firstName} ${youth.lastName}` }))}
        value={selectedYouthIds}
        onChange={onChange}
        loading={loading}
        error={error}
        emptyMessage={enrollmentRequired ? 'No youth are enrolled in this cycle.' : 'No youth have checked into this session yet.'}
      />
    </FormFieldGroup>
  );
}
