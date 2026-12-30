import Label from '../../../../../common/components/Label/Label';
import type { Hours } from '../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import '../../utils/hoursCategoryColors.css';
import './HoursCategoryLabel.css';

interface HoursCategoryLabelProps {
  entry: Pick<Hours, 'category' | 'categoryLabel'>;
}

/**
 * Displays the saved work category in Hours tables and calendars.
 * @example <HoursCategoryLabel entry={entry} />
 */
export default function HoursCategoryLabel({ entry }: HoursCategoryLabelProps) {
  const { category, categoryLabel } = entry;

  return (
    <Label className={`hours-category-label hours-category ${category}`}>
      {categoryLabel}
    </Label>
  );
}
