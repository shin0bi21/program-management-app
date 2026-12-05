import type { ReactElement } from 'react';
import Label, { type LabelTone } from '../../../../../common/components/Label/Label';
import type { Hours } from '../../types';
import './HoursCategoryLabel.css';

const categoryTones = {
  session: 'positive',
  planning_prep: 'info',
  marketing: 'attention',
  accounting: undefined,
  meeting: 'info',
  outreach: 'attention',
  maintenance: undefined,
  other: 'neutral',
} as const satisfies Record<Hours['category'], LabelTone | undefined>;

interface HoursCategoryLabelProps {
  item: Pick<Hours, 'category' | 'categoryLabel'>;
}

/**
 * Displays the saved work category in Hours tables and calendars.
 * @example <HoursCategoryLabel item={entry} />
 */
export default function HoursCategoryLabel({ item }: HoursCategoryLabelProps): ReactElement {
  const { category, categoryLabel } = item;

  return (
    <Label tone={categoryTones[category]} className={`hours-category-label--${category}`}>
      {categoryLabel}
    </Label>
  );
}
