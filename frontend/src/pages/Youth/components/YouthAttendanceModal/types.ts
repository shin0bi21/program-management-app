import type { SessionAttendance } from '../../../../../../backend/src/common/contracts/attendance.schemas';
import type { SessionNote } from '../../../../../../backend/src/features/programming/sessions/contracts/session.schemas';

export interface SessionNoteTarget {
  session: SessionAttendance;
  note: SessionNote | null;
}

export interface SessionNoteUnlinkTarget {
  session: SessionAttendance;
  note: SessionNote;
}
