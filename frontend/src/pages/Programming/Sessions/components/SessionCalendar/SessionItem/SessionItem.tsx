import type { ItemCalendarProps } from '../../../../../../common/components/TimelineCalendar/types';
import Item from '../../../../../../common/components/TimelineCalendar/components/Item/Item';
import StatusLabel from '../../../../../../common/components/StatusLabel/StatusLabel';
import SessionTypeLabel from '../../SessionTypeLabel/SessionTypeLabel';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { formatShortDate } from '../../../../../../common/utils/date';
import { formatSessionTime } from '../../../utils/sessionSchedule';
import './SessionItem.css';

interface SessionItemProps<TRow, TItemData> {
  calendar?: ItemCalendarProps<TRow, TItemData>;
  session: Session;
  selected?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * Displays a session title with type/status badges in details and a full schedule in its accessible name.
 * @param props.session - Session with one date and ordered clock times and program/cycle names.
 * @param props.calendar - Placement and interaction callbacks supplied by TimelineCalendar.
 * @example A session on August 10 at 17:00 shows that saved date and start time.
 */
export default function SessionItem<TRow, TItemData>({
  calendar,
  session,
  selected = false,
  onEdit,
  onDelete,
}: SessionItemProps<TRow, TItemData>) {
  const date = formatShortDate(session.date);
  const startTime = formatSessionTime(session.startTime);
  const endTime = formatSessionTime(session.endTime);

  return <Item
    calendar={calendar}
    id={session.id}
    selected={selected}
    ariaLabel={`${session.title}, ${session.program}, ${session.cycle ?? 'Outside cycle dates'}, ${session.sessionType}, ${date}, ${startTime} to ${endTime}, ${session.statusLabel}`}
    summary={session.title}
    detailTitle={session.title}
    detailBadges={<>
      <SessionTypeLabel name={session.sessionType} />
      <StatusLabel status={session.status} label={session.statusLabel} />
    </>}
    details={[
      { label: 'Program', value: session.program },
      { label: 'Cycle', value: session.cycle },
      { label: 'Date', value: date, sectionStart: true },
      { label: 'Start Time', value: startTime },
      { label: 'End Time', value: endTime },
      ...(session.description ? [{ label: 'Description', value: session.description, multiline: true }] : []),
    ]}
    onEdit={onEdit}
    onDelete={onDelete}
    className={`session-item ${session.status}`}
  />;
}
