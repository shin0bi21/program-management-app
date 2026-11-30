import type { ReactElement, ReactNode } from 'react';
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

/**
 * Displays optional session roster checkboxes for linking youth to a note or attachment.
 * @param props - Session enrollment mode, loaded roster, selection state, and toggle callback.
 * @example <SessionYouthChecklist enrollmentRequired roster={roster} selectedYouthIds={ids} loading={false} disabled={false} onToggle={toggle} />
 */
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
  let content: ReactNode;
  if (loading) {
    content = <p>Loading youth…</p>;
  } else if (error) {
    content = <p className="form-error" role="alert">{error}</p>;
  } else if (roster.length > 0) {
    content = (
      <Checklist
        variant="form"
        ariaLabel="Link youth"
        options={roster.map(youth => ({ id: youth.youthId, label: `${youth.firstName} ${youth.lastName}` }))}
        value={selectedYouthIds}
        onToggle={onToggle}
        disabled={disabled}
      />
    );
  } else {
    content = <p>{enrollmentRequired ? 'No youth are enrolled in this cycle.' : 'No youth have checked into this session yet.'}</p>;
  }

  return (
    <FormFieldGroup label="Link youth" className={className} disabled={disabled}>
      {content}
    </FormFieldGroup>
  );
}
