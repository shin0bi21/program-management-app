import type { ReactElement } from 'react';
import Label from '../../../../../common/components/Label/Label';
import type { Session } from '../../../../../common/types/session';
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
}: SessionTypeLabelProps): ReactElement {
  const modifier = modifiersByName[name] ?? 'regular';

  return (
    <Label className={`session-type-label session-type-label--${modifier}`}>
      {name}
    </Label>
  );
}
