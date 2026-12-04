import Label, { type LabelTone } from '../../../../../common/components/Label/Label';
import type { Hours } from '../../types';

const categoryTones = {
  session: 'positive',
  planning_prep: 'info',
  marketing: 'attention',
  accounting: 'positive',
  administration: 'neutral',
  meeting: 'info',
  outreach: 'attention',
  maintenance: 'neutral',
  other: 'neutral',
} as const satisfies Record<Hours['category'], LabelTone>;

/** Displays the saved work category in Hours tables and calendars. @example <HoursCategoryLabel item={entry} /> */
export default function HoursCategoryLabel({ item }: { item: Pick<Hours, 'category' | 'categoryLabel'> }) {
  return <Label tone={categoryTones[item.category]}>{item.categoryLabel}</Label>;
}
