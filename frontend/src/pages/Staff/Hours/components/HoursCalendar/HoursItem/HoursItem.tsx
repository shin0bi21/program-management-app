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
  item: Hours,
  { onEdit, onDelete }: HoursItemOptions = {},
): CalendarItem {
  return {
    id: item.id,
    ...getHoursRange(item),
    className: 'hours-item',
    ariaLabel: `${item.categoryLabel}, ${formatHours(item.hours)}`,
    leading: `${item.hours}h`,
    summary: <HoursCategoryLabel item={item} />,
    details: [
      { label: 'Program', value: item.program },
      { label: 'Category', value: item.categoryLabel },
      { label: 'Hours', value: item.hours, sectionStart: true },
      { label: 'Notes', value: item.note, multiline: true },
    ],
    onEdit,
    onDelete,
  };
}
