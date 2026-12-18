import Label from '../../../../../common/components/Label/Label';
import type { Session } from '../../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';
import './SessionTypeLabel.css';

interface SessionTypeLabelProps {
  name: Session['sessionType'];
}

const modifiersByName: Partial<Record<Session['sessionType'], string>> = {
  'Guest Speaker': 'guest-speaker',
  'Field Trip': 'field-trip',
};

/**
 * Displays a styled session type badge for table cells or calendar items.
 * @param props - Session type display name.
 * @example <SessionTypeLabel name="Field Trip" />
 */
export default function SessionTypeLabel({
  name,
}: SessionTypeLabelProps) {
  const modifier = modifiersByName[name] ?? 'regular';

  return (
    <Label className={`session-type-label session-type-label--${modifier}`}>
      {name}
    </Label>
  );
}
