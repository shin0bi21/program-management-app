import type { CalendarItem } from '../../../../../../common/components/TimelineCalendar/types';
import StatusLabel from '../../../../../../common/components/StatusLabel/StatusLabel';
import SessionTypeLabel from '../../SessionTypeLabel/SessionTypeLabel';
import type { Session } from '../../../../../../../../backend/src/features/programming/sessions/common/contracts/session.schemas';
import { formatShortDate } from '../../../../../../common/utils/date';
import { formatSessionTime } from '../../../utils/sessionSchedule';
import { getSessionRange } from '../hooks/useSessionCalendarData';
import './SessionItem.css';

interface SessionItemOptions {
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * Builds the shared calendar item display and actions for a session.
 * @example buildSessionItem(session, { onEdit: openEditor })
 */
export default function buildSessionItem(
  session: Session,
  { onEdit, onDelete }: SessionItemOptions = {},
): CalendarItem {
  const date = formatShortDate(session.date);
  const startTime = formatSessionTime(session.startTime);
  const endTime = formatSessionTime(session.endTime);

  return {
    id: session.id,
    ...getSessionRange(session),
    className: `session-item ${session.status}`,
    ariaLabel: `${session.title}, ${session.program}, ${session.cycle ?? 'Outside cycle dates'}, ${session.sessionType}, ${date}, ${startTime} to ${endTime}, ${session.statusLabel}`,
    summary: session.title,
    detailTitle: session.title,
    detailBadges: <>
      <SessionTypeLabel name={session.sessionType} />
      <StatusLabel status={session.status} label={session.statusLabel} />
    </>,
    details: [
      { label: 'Program', value: session.program },
      { label: 'Cycle', value: session.cycle },
      { label: 'Date', value: date, sectionStart: true },
      { label: 'Start Time', value: startTime },
      { label: 'End Time', value: endTime },
      ...(session.description ? [{ label: 'Description', value: session.description, multiline: true }] : []),
    ],
    onEdit,
    onDelete,
  };
}
