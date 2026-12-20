import Label from '../../../../../common/components/Label/Label';
import type { Session } from '../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import './SessionTypeLabel.css';

interface SessionTypeLabelProps {
  name: Session['sessionType'];
}

/**
 * Displays a styled session type badge for table cells or calendar items.
 * @param props - Session type display name.
 * @example <SessionTypeLabel name="Field Trip" />
 */
export default function SessionTypeLabel({
  name,
}: SessionTypeLabelProps) {
  if (name === 'Guest Speaker') return <Label className="session-type-label" tone="warning">{name}</Label>;

  const type = name === 'Field Trip' ? 'field-trip' : 'regular';

  return (
    <Label className={`session-type-label ${type}`}>
      {name}
    </Label>
  );
}
