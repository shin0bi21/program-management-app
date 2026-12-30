import type { CalendarItem } from '../../../../../../common/components/TimelineCalendar/types';
import { formatHours } from '../../../../../../common/utils/date';
import type { Hours } from '../../../../../../../../backend/src/features/staff/hours/common/contracts/hours.schemas';
import HoursCategoryLabel from '../../HoursCategoryLabel/HoursCategoryLabel';
import { getHoursRange } from '../hooks/useHoursCalendarData';
import './HoursItem.css';

interface HoursItemOptions {
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * Builds the shared calendar item display and actions for an Hours entry.
 * @example buildHoursItem(entry, { onEdit: openEditor })
 */
export default function buildHoursItem(
  entry: Hours,
  { onEdit, onDelete }: HoursItemOptions = {},
): CalendarItem {
  return {
    id: entry.id,
    ...getHoursRange(entry),
    className: 'hours-item',
    ariaLabel: `${entry.categoryLabel}, ${formatHours(entry.hours)}`,
    leading: `${entry.hours}h`,
    summary: <HoursCategoryLabel entry={entry} />,
    details: [
      { label: 'Program', value: entry.program },
      { label: 'Category', value: entry.categoryLabel },
      { label: 'Hours', value: entry.hours, sectionStart: true },
      { label: 'Notes', value: entry.note, multiline: true },
    ],
    onEdit,
    onDelete,
  };
}
