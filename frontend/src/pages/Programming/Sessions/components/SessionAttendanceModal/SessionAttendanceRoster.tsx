import AttendanceStatusSelect from '../../../../../common/features/AttendanceStatusSelect/AttendanceStatusSelect';
import type { AttendanceStatus } from '../../../../../../../backend/src/common/contracts/validation/programming';
import type { SessionRosterMember } from '../../../../../../../backend/src/features/programming/sessions/attendance/contracts/sessionAttendance.schemas';
import './SessionAttendanceRoster.css';

interface SessionAttendanceRosterProps {
  roster: SessionRosterMember[];
  statuses: Record<string, AttendanceStatus | ''>;
  onStatusChange: (youthId: string, status: AttendanceStatus | '') => void;
}

/**
 * Displays enrolled session roster members with per-youth attendance status selectors.
 * @param props - Roster rows, draft status map, and change handler.
 * @example <SessionAttendanceRoster roster={roster} statuses={statuses} onStatusChange={selectStatus} />
 */
export default function SessionAttendanceRoster({
  roster,
  statuses,
  onStatusChange,
}: SessionAttendanceRosterProps) {
  if (!roster.length) {
    return (
      <p className="empty-state">
        No youth were enrolled for this session.
      </p>
    );
  }

  return (
    <div className="attendance-roster">
      {roster.map(member => (
        <div key={member.youthId} className="row">
          <span>{member.firstName} {member.lastName}</span>
          <AttendanceStatusSelect
            id={`attendance-${member.youthId}`}
            ariaLabel={`Attendance for ${member.firstName} ${member.lastName}`}
            enrollmentRequired={true}
            value={statuses[member.youthId] ?? ''}
            onChange={value => onStatusChange(member.youthId, value)}
          />
        </div>
      ))}
    </div>
  );
}
