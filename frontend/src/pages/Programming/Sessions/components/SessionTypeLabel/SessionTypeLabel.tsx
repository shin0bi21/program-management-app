import type { ReactElement } from 'react';
import Label from '../../../../../common/components/Label/Label';
import './SessionTypeLabel.css';

interface SessionTypeLabelProps {
  name: string;
}

const modifiersByName: Record<string, string> = {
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
