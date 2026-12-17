import type { SessionAttendance } from '../../../../../../backend/src/contracts/programming/attendance/attendance.schemas';
import type { SessionNote } from '../../../../../../backend/src/contracts/programming/sessions/session.schemas';

export interface SessionNoteTarget {
  session: SessionAttendance;
  note: SessionNote | null;
}

export interface SessionNoteUnlinkTarget {
  session: SessionAttendance;
  note: SessionNote;
}
