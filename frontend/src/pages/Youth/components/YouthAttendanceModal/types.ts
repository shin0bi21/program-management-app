import type { SessionAttendance } from '../../../../common/features/Attendance/api/attendance.api';
import type { SessionNote } from '../../../Programming/Sessions/types';

export interface SessionNoteTarget {
  session: SessionAttendance;
  note: SessionNote | null;
}

export interface SessionNoteUnlinkTarget {
  session: SessionAttendance;
  note: SessionNote;
}
