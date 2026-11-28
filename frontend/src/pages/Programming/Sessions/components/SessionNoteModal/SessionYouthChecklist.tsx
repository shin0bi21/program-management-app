import type { ReactElement } from 'react';
import type { Session } from '../../../../../common/features/programming/sessions/types';
import type { SessionRosterMember } from '../../types';
import Checklist from '../../../../../common/components/Checklist/Checklist';
import FormFieldGroup from '../../../../../common/components/FormField/FormFieldGroup';

interface SessionYouthChecklistProps {
  enrollmentRequired: Session['enrollmentRequired'];
  roster: readonly SessionRosterMember[];
  selectedYouthIds: readonly string[];
  loading: boolean;
  error?: string;
  disabled: boolean;
  className?: string;
  onToggle: (youthId: string) => void;
}

export default function SessionYouthChecklist({
  enrollmentRequired,
  roster,
  selectedYouthIds,
  loading,
  error,
  disabled,
  className = 'session-note-youth',
  onToggle,
}: SessionYouthChecklistProps): ReactElement {
  return (
    <FormFieldGroup label="Link youth" className={className} disabled={disabled}>
      {loading ? (
        <p>Loading youth…</p>
      ) : error ? (
        <p className="form-error" role="alert">{error}</p>
      ) : roster.length > 0 ? (
        <Checklist
          variant="form"
          ariaLabel="Link youth"
          options={roster.map(youth => ({ id: youth.youthId, label: `${youth.firstName} ${youth.lastName}` }))}
          value={selectedYouthIds}
          onToggle={onToggle}
          disabled={disabled}
        />
      ) : (
        <p>{!enrollmentRequired
          ? 'No youth have checked into this session yet.'
          : 'No youth are enrolled in this cycle.'}</p>
      )}
    </FormFieldGroup>
  );
}
