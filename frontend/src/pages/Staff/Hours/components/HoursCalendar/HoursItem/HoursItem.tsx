import type { ItemCalendarProps } from '../../../../../../common/components/TimelineCalendar/types';
import Item from '../../../../../../common/components/TimelineCalendar/components/Item/Item';
import { formatHours } from '../../../../../../common/utils/date';
import type { Hours } from '../../../../../../../../backend/src/features/staff/hours/contracts/hours.schemas';
import HoursCategoryLabel from '../../HoursCategoryLabel/HoursCategoryLabel';
import './HoursItem.css';

interface HoursItemProps<TRow, TItemData> {
  calendar?: ItemCalendarProps<TRow, TItemData>;
  item: Hours;
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * Displays an Hours entry and its available actions.
 * @example <HoursItem item={entry} onEdit={openEditor} />
 */
export default function HoursItem<TRow, TItemData>({ calendar, item, onEdit, onDelete }: HoursItemProps<TRow, TItemData>) {
  return <Item
    calendar={calendar}
    id={item.id}
    className="hours-item"
    ariaLabel={`${item.categoryLabel}, ${formatHours(item.hours)}`}
    leading={`${item.hours}h`}
    summary={<HoursCategoryLabel item={item} />}
    detailTitle={item.sessionTitle}
    details={[
      { label: 'Program', value: item.program },
      { label: 'Category', value: item.categoryLabel },
      { label: 'Hours', value: item.hours, sectionStart: true },
      { label: 'Notes', value: item.note, multiline: true },
    ]}
    onEdit={onEdit}
    onDelete={onDelete}
  />;
}
